import { renderBackground } from './render-background.ts';

const [tone, ...args] = process.argv.slice(2);
const usage = 'node render-streaks.ts <purple|coral|green> output.png';

if (tone !== 'purple' && tone !== 'coral' && tone !== 'green') {
  console.error(`Usage: ${usage}`);
  process.exit(1);
}

renderBackground(`streaks-${tone}`, args, usage);
