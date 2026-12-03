import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const [first, second, output] = process.argv.slice(2);

if (!first || !second || !output || process.argv.length !== 5) {
  throw new Error('Usage: node compare.ts <capture-a> <capture-b> <output.html>');
}

const pngSignature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

async function readPng(directory: string, name: string) {
  const path = join(directory, name);
  const data = await readFile(path);

  if (
    data.length < 33 ||
    !data.subarray(0, 8).equals(pngSignature) ||
    data.readUInt32BE(8) !== 13 ||
    data.toString('ascii', 12, 16) !== 'IHDR'
  ) {
    throw new Error(`Invalid PNG header: ${path}`);
  }

  const width = data.readUInt32BE(16);
  const height = data.readUInt32BE(20);

  if (!width || !height) {
    throw new Error(`Invalid PNG dimensions: ${path}`);
  }

  return { width, height, data };
}

async function captures(directory: string) {
  const entries = await readdir(directory, { withFileTypes: true });

  return entries
    .filter((entry) => entry.isFile() && /\.png$/i.test(entry.name))
    .map((entry) => entry.name)
    .toSorted();
}

function escapeHtml(value: string) {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

const [firstNames, secondNames] = await Promise.all([captures(first), captures(second)]);
const firstSet = new Set(firstNames);
const secondSet = new Set(secondNames);
const missing = [
  ...firstNames.filter((name) => !secondSet.has(name)).map((name) => `${name} missing from B`),
  ...secondNames.filter((name) => !firstSet.has(name)).map((name) => `${name} missing from A`),
];

if (missing.length) {
  throw new Error(missing.join('\n'));
}

if (!firstNames.length) {
  throw new Error('No PNG captures found');
}

const sections = [];

for (const name of firstNames) {
  const [a, b] = await Promise.all([readPng(first, name), readPng(second, name)]);

  if (a.width !== b.width || a.height !== b.height) {
    throw new Error(
      `Different dimensions for ${name}: ${a.width}×${a.height} and ${b.width}×${b.height}`,
    );
  }

  sections.push(`<section>
  <h2>${escapeHtml(name)} · ${a.width} × ${a.height}</h2>
  <div class="pair">
    ${[a, b]
      .map(({ data }, index) => {
        const label = index === 0 ? 'A' : 'B';
        const source = `data:image/png;base64,${data.toString('base64')}`;

        return `<figure><figcaption>${label}</figcaption><a href="${source}" download="${label}.png"><img src="${source}" width="${a.width}" height="${a.height}" alt="Version ${label}"></a></figure>`;
      })
      .join('\n    ')}
  </div>
</section>`);
}

await writeFile(
  output,
  `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Design comparison</title>
<style>
  body { margin: 24px; font: 16px/1.5 system-ui, sans-serif; }
  h2 { font-size: 1rem; }
  .pair { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; }
  figure { margin: 0; }
  figcaption { margin-bottom: 4px; font-weight: 600; }
  img { display: block; max-width: 100%; height: auto; }
</style>
<h1>Design comparison</h1>
<p>Select an image to download its original size.</p>
${sections.join('\n')}
</html>
`,
  { flag: 'wx' },
);
console.log(output);
