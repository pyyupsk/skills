import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';

import { chromium, pageUrl } from './browser.ts';

const usage =
  'Usage: node check.ts <url-or-html-file> <output-directory> <action-label> <result-selector> [--layout]';
const viewports = [
  { name: 'desktop', width: 1440, height: 900 },
  { name: 'mobile', width: 390, height: 844 },
];

function captureCases(layout: boolean) {
  if (!layout) {
    return viewports.map(({ name, width, height }) => ({
      name,
      width,
      height,
      colorScheme: 'light' as const,
    }));
  }

  const sizes = [...viewports, { name: 'narrow', width: 320, height: 760 }];

  return (['light', 'dark'] as const).flatMap((colorScheme) =>
    sizes.map(({ name, width, height }) => ({
      name: `${name}-${colorScheme}`,
      width,
      height,
      colorScheme,
    })),
  );
}

async function check(
  source: string,
  out: string,
  label: string,
  selector: string,
  layout: boolean,
) {
  const url = pageUrl(source);
  const browser = await chromium().launch();
  const failures: string[] = [];

  try {
    await mkdir(out, { recursive: true });

    for (const { name, width, height, colorScheme } of captureCases(layout)) {
      const context = await browser.newContext({
        viewport: { width, height },
        colorScheme,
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

const layout = extra.length === 1 && extra[0] === '--layout';

if (!source || !out || !label || !selector || (extra.length && !layout)) {
  console.error(usage);
  process.exitCode = 2;
} else {
  try {
    await check(source, out, label, selector, layout);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}
