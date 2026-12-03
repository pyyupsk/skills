import { mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import type * as Playwright from 'playwright';

const usage =
  'Usage: node check.ts <url-or-html-file> <output-directory> <action-label> <result-selector>';
const viewports = [
  { name: 'desktop', width: 1440, height: 900 },
  { name: 'mobile', width: 390, height: 844 },
];

function chromium(): Playwright.BrowserType {
  for (const from of [import.meta.url, join(process.cwd(), 'package.json')]) {
    const require = createRequire(from);
    let entry: string;

    try {
      entry = require.resolve('playwright');
    } catch (error) {
      if (!(error instanceof Error) || !('code' in error) || error.code !== 'MODULE_NOT_FOUND') {
        throw error;
      }

      continue;
    }

    const playwright: typeof Playwright = require(entry);

    return playwright.chromium;
  }

  throw new Error(
    'Install Playwright in the current workspace and run npx playwright install chromium.',
  );
}

async function check(source: string, out: string, label: string, selector: string) {
  const url = /^https?:\/\//i.test(source) ? source : pathToFileURL(resolve(source)).href;
  const browser = await chromium().launch();
  const failures: string[] = [];

  try {
    await mkdir(out, { recursive: true });

    for (const { name, width, height } of viewports) {
      const context = await browser.newContext({
        viewport: { width, height },
        reducedMotion: 'reduce',
      });

      try {
        const page = await context.newPage();
        const errors: string[] = [];

        page.on('pageerror', (error) => errors.push(error.message));
        const response = await page.goto(url, { waitUntil: 'load' });

        if (response && !response.ok()) {
          throw new Error(`page returned HTTP ${response.status()}`);
        }

        await page.evaluate(async () => {
          await document.fonts.ready;
        });
        await page.screenshot({ path: join(out, `${name}.png`), animations: 'disabled' });
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth > window.innerWidth,
        );

        if (overflow) {
          throw new Error(`page overflows horizontally`);
        }

        const result = page.locator(selector);

        if (await result.isVisible()) {
          throw new Error(`action result is already visible`);
        }

        const link = page.getByRole('link', { name: label, exact: true });
        const button = page.getByRole('button', { name: label, exact: true });

        await link.or(button).click({ timeout: 5000 });
        await result.waitFor({ state: 'visible', timeout: 5000 });

        if (errors.length) {
          throw new Error(errors.join('; '));
        }

        console.log(`${name} ${width}×${height}: captured; "${label}" revealed ${selector}`);
      } catch (error) {
        failures.push(`${name}: ${error instanceof Error ? error.message : String(error)}`);
      } finally {
        await context.close();
      }
    }
  } finally {
    await browser.close();
  }

  if (failures.length) {
    throw new Error(failures.join('\n'));
  }
}

const [source, out, label, selector, ...extra] = process.argv.slice(2);

if (!source || !out || !label || !selector || extra.length) {
  console.error(usage);
  process.exitCode = 2;
} else {
  try {
    await check(source, out, label, selector);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}
