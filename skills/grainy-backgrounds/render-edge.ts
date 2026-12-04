import { renderBackground } from './render-background.ts';

const [tone, ...args] = process.argv.slice(2);
const usage = 'node render-edge.ts <purple|green> output.png';

if (tone !== 'purple' && tone !== 'green') {
  console.error(`Usage: ${usage}`);
  process.exit(1);
}

renderBackground(tone, args, usage);
