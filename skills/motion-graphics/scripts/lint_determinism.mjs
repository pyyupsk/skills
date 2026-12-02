#!/usr/bin/env node
// Flags non-deterministic patterns that break frame-exact Remotion renders.
// Usage: node lint_determinism.mjs [dir=src] ; exit 1 if findings.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, extname } from 'node:path';

const root = process.argv[2] ?? 'src';
const exts = new Set(['.ts', '.tsx', '.js', '.jsx', '.css', '.scss']);
const skip = new Set(['node_modules', 'build', 'out', '.git', '.next']);

const rules = [
  { re: /Math\.random\s*\(/, msg: "Math.random(): use random('seed') from remotion" },
  { re: /Date\.now\s*\(|new Date\s*\(\s*\)/, msg: 'wall-clock time: derive from frame/fps' },
  { re: /performance\.now\s*\(/, msg: 'performance.now(): derive from frame/fps' },
  { re: /\bsetTimeout\s*\(|\bsetInterval\s*\(/, msg: 'timers: use frame-based logic' },
  { re: /requestAnimationFrame\s*\(/, msg: 'requestAnimationFrame: use useCurrentFrame' },
  {
    re: /\buseFrame\s*\(/,
    msg: 'useFrame() from @react-three/fiber: drive Three.js from useCurrentFrame',
  },
  { re: /@keyframes\b/, msg: 'CSS @keyframes: animate from frame instead' },
  {
    re: /(^|[\s;{"'`])animation\s*:|animation-name\s*:|animationName\s*:/,
    msg: 'CSS animation: animate from frame instead',
  },
  {
    re: /(^|[\s;{"'`])transition\s*:|transition-property\s*:|transitionProperty\s*:|transition:\s*['"`]/,
    msg: 'CSS transition: animate from frame instead',
  },
  {
    re: /\banimate-(spin|ping|pulse|bounce)\b|\btransition(-\w+)?\b(?=[^"'`]*["'`])/,
    msg: 'Tailwind animate-*/transition-*: not frame-deterministic',
    tailwindOnly: true,
  },
];

const findings = [];
const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    if (skip.has(name)) {
      continue;
    }

    const p = join(dir, name);
    const s = statSync(p);

    if (s.isDirectory()) {
      walk(p);
      continue;
    }

    if (!exts.has(extname(p))) {
      continue;
    }

    const lines = readFileSync(p, 'utf8').split('\n');
    lines.forEach((line, i) => {
      if (/lint-ok/.test(line)) {
        return;
      } // escape hatch: // lint-ok: reason

      const code = line.replace(/\/\/.*$/, ''); // ignore line comments

      for (const r of rules) {
        if (r.tailwindOnly) {
          if (!/className\s*=|class\s*=/.test(code)) {
            continue;
          }

          if (!/\b(animate-(spin|ping|pulse|bounce)|transition(-\w+)?|duration-\d+)\b/.test(code)) {
            continue;
          }

          findings.push(`${p}:${i + 1}  ${r.msg}`);
          continue;
        }

        if (r.re.test(code)) {
          findings.push(`${p}:${i + 1}  ${r.msg}`);
        }
      }
    });
  }
};

try {
  walk(root);
} catch (e) {
  console.error(`cannot read ${root}: ${e.message}`);
  process.exit(2);
}

if (findings.length) {
  console.error(findings.join('\n'));
  console.error(`\n${findings.length} finding(s). Add "// lint-ok: reason" on a line to allow it.`);
  process.exit(1);
}

console.log('determinism lint: clean');
