import { constants } from 'node:fs';
import { copyFile, mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, extname, join, resolve } from 'node:path';
import { setTimeout } from 'node:timers/promises';

import { chromium, pageUrl } from './browser.ts';

const usage =
  'Usage: node record.ts <url-or-html-file> <out.webm> <width>x<height> <seconds> [action-label]';

type Viewport = { width: number; height: number };

function readViewport(value: string): Viewport | undefined {
  const size = /^(\d+)x(\d+)$/.exec(value);

  if (!size) {
    return undefined;
  }

  const width = Number(size[1]);
  const height = Number(size[2]);

  if (
    !Number.isSafeInteger(width) ||
    !Number.isSafeInteger(height) ||
    width < 2 ||
    height < 2 ||
    width % 2 ||
    height % 2
  ) {
    return undefined;
  }

  return { width, height };
}

async function record(
  source: string,
  out: string,
  viewport: Viewport,
  duration: number,
  label?: string,
) {
  const directory = await mkdtemp(join(tmpdir(), 'design-director-video-'));

  try {
    const browser = await chromium().launch();

    try {
      const context = await browser.newContext({
        viewport,
        recordVideo: { dir: directory, size: viewport },
      });
      const page = await context.newPage();
      const video = page.video();
      const errors: string[] = [];

      page.on('pageerror', (error) => errors.push(error.message));

      if (!video) {
        throw new Error('Playwright did not start recording.');
      }

      const response = await page.goto(pageUrl(source), { waitUntil: 'load' });

      if (response && !response.ok()) {
        throw new Error(`Page returned HTTP ${response.status()}.`);
      }

      await page.evaluate(async () => {
        await document.fonts.ready;
      });

      if (label) {
        const link = page.getByRole('link', { name: label, exact: true });
        const button = page.getByRole('button', { name: label, exact: true });

        await link.or(button).click({ timeout: 5000 });
      }

      await setTimeout(duration * 1000);
      await context.close();

      if (errors.length) {
        throw new Error(errors.join('\n'));
      }

      const target = resolve(out);

      await mkdir(dirname(target), { recursive: true });
      await copyFile(await video.path(), target, constants.COPYFILE_EXCL);
      console.log(`Recorded ${viewport.width}×${viewport.height} WebM: ${target}`);
    } finally {
      await browser.close();
    }
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

const [source, out, size, seconds, label, ...extra] = process.argv.slice(2);
const viewport = size ? readViewport(size) : undefined;
const duration = Number(seconds);

if (
  !source ||
  !out ||
  extname(out) !== '.webm' ||
  !viewport ||
  !Number.isFinite(duration) ||
  duration < 0.1 ||
  duration * 1000 > 2_147_483_647 ||
  extra.length
) {
  console.error(usage);
  console.error(
    'Use positive, even pixel dimensions and a recording time of at least 0.1 seconds.',
  );
  process.exitCode = 2;
} else {
  try {
    await record(source, out, viewport, duration, label);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}
