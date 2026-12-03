import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import type * as Playwright from 'playwright';

export function chromium(): Playwright.BrowserType {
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

export function pageUrl(source: string): string {
  return /^https?:\/\//i.test(source) ? source : pathToFileURL(resolve(source)).href;
}
