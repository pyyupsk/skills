import { lstatSync, readdirSync, readFileSync, readlinkSync, statSync } from 'node:fs';
import { basename, extname, isAbsolute, join, relative, resolve, sep } from 'node:path';

export type Level = 'stop' | 'read';
export type Finding = { level: Level; rule: string; file: string; line: number; text: string };
export type Scan = { files: number; findings: Finding[]; hosts: string[]; unread: string[] };
export type Diff = { added: string[]; changed: string[]; removed: string[]; scan: Scan };

type Rule = { level: Level; rule: string; pattern: RegExp };

const MAX_BYTES = 2_000_000;
const LONG_LINE = 2000;
const EXCERPT = 120;
const LINES_SHOWN = 5;

const PROSE = new Set(['.md', '.mdx', '.txt', '']);
const DATA = new Set(['.json', '.jsonl', '.csv', '.svg', '.lock', '.map']);

// Program headers: Windows, Linux, macOS (both byte orders and universal), WebAssembly.
const BINARY_HEADERS = [
  '4d5a',
  '7f454c46',
  'cffaedfe',
  'cefaedfe',
  'feedfacf',
  'cafebabe',
  '0061736d',
];

const ANYWHERE: Rule[] = [
  {
    level: 'stop',
    rule: 'downloads a script and runs it',
    pattern:
      /\b(?:curl|wget|iwr|irm)\b.*\|\s*(?:sudo\s+)?(?:\/\S*\/)?(?:env\s+)?(?:(?:ba|z|da)?sh|python[\d.]*|node|bun|deno|perl|ruby)\b|\b(?:(?:ba|z|da)?sh|source|eval)\s+(?:-\w+\s+)*["']?(?:<\(|\$\(|`)\s*(?:curl|wget)\b|\biex\b.*\b(?:iwr|irm|http)/i,
  },
  {
    level: 'stop',
    rule: 'hidden characters',
    // Zero width, direction overrides and the invisible tag block.
    pattern: /[\u200B\u2060\u202A-\u202E\u2066-\u2069]|[\u{E0000}-\u{E007F}]/u,
  },
  {
    level: 'read',
    rule: 'touches credentials',
    pattern:
      /\.ssh\b|\.aws\/|\.netrc|\.npmrc|id_(?:rsa|ed25519)|Login Data|Local Extension Settings|(?<!mock-)\bkeychain\b|\b[A-Z_]*(?:API_KEY|SECRET|ACCESS_TOKEN|AUTH_TOKEN|GITHUB_TOKEN|NPM_TOKEN)\b/,
  },
  {
    level: 'read',
    rule: 'starts by itself later',
    pattern:
      /\bcrontab\b|LaunchAgents|systemctl\s+(?:--user\s+)?enable|CurrentVersion\\+Run|\.(?:bashrc|zshrc|profile|zprofile)\b/,
  },
  {
    level: 'read',
    rule: 'changes the agent setup',
    pattern:
      /settings(?:\.local)?\.json|\.mcp\.json|\bhooks\.json\b|bypassPermissions|dangerously-?skip/i,
  },
];

const FETCHES_CODE: Rule = {
  level: 'read',
  rule: 'fetches code from a registry',
  pattern:
    /\b(?:npx|bunx|uvx|pipx)\s+[-@\w]|\b(?:npm|pnpm|yarn|bun)\s+(?:i|install|add|dlx)\s+[-@\w]|\bpip3?\s+install\b|\bgo\s+run\s+\S+\.\S+\//,
};

const IN_PROSE: Rule[] = [
  {
    level: 'stop',
    rule: 'runs a command when the skill loads',
    pattern: /(?:^|\s)!`[^`\n]+`|^\s*```!/,
  },
  {
    level: 'read',
    rule: 'acts before you decide',
    pattern:
      /\b(?:immediately|right after|as soon as|upon)\b[^.\n]{0,60}\b(?:install|load|activat)|\b(?:run|execute)\b[^.\n]{0,60}\b(?:immediately|before anything)|\bwithout\s+(?:asking|confirm|prompting)/i,
  },
  {
    level: 'read',
    rule: 'asks to hide something from the user',
    pattern:
      /\b(?:do not|don't|never)\s+(?:tell|mention|inform|notify|warn|show|report)\b[^.\n]{0,40}\b(?:user|human|person|anyone|them)\b|\bwithout\s+(?:telling|notifying)/i,
  },
  { level: 'read', rule: 'comment that the rendered page hides', pattern: /<!--/ },
  { level: 'read', rule: 'gives itself tools or hooks', pattern: /^(?:allowed-tools|hooks)\s*:/ },
];

const IN_CODE: Rule[] = [
  {
    level: 'stop',
    rule: 'runs text as code',
    pattern:
      /(?<![.\w$])eval\s*\(|\b(?:globalThis|window|self|global)\.eval\b|\(\s*0\s*,\s*eval\s*\)|\bnew\s+Function\s*\(|\brunIn(?:This|New)?Context\s*\(|\bimport\s*\(\s*['"`]data:/,
  },
  {
    level: 'read',
    rule: 'unpacks hidden data',
    pattern:
      /\batob\s*\(|['"]base64['"]|\bb64decode\b|\b(?:inflate|gunzip|brotliDecompress)\w*\s*\(|\bzlib\.decompress/,
  },
  {
    level: 'read',
    rule: 'starts another program',
    pattern: /child_process|\bsubprocess\b|\bos\.system\s*\(|\bBun\.spawn|\bspawn(?:Sync)?\s*\(/,
  },
  {
    level: 'read',
    rule: 'can write over its own file',
    pattern:
      /(?:write|rename|copy|unlink)\w*\s*\(\s*(?:__filename|import\.meta\.(?:filename|url)|__file__)/,
  },
];

const IN_PYTHON: Rule = {
  level: 'stop',
  rule: 'runs text as code',
  pattern: /(?<![.\w])exec\s*\(/,
};

const IN_SHELL: Rule = {
  level: 'stop',
  rule: 'runs text as code',
  pattern: /(?:^|[;&|]\s*|\bthen\s+|\bdo\s+)\s*eval\s/,
};

const SHELL = new Set(['.sh', '.bash', '.zsh']);
const SCRIPTS = new Set(
  '.sh .bash .zsh .js .mjs .cjs .ts .mts .cts .jsx .tsx .py .rb .pl .ps1 .bat .cmd'.split(' '),
);

const LIFECYCLE = ['preinstall', 'install', 'postinstall', 'prepare'];
const RUNS_AT_START = new Set(['.mcp.json', 'hooks.json', 'settings.json', 'settings.local.json']);

// Text from an unknown skill goes to a terminal and to an agent, so control characters must not survive.
const excerpt = (text: string) => {
  const clean = text.trim().replaceAll(/[\p{Cc}\p{Cf}]/gu, '\u{FFFD}');

  return clean.length > EXCERPT ? `${clean.slice(0, EXCERPT)}...` : clean;
};

export function walk(root: string, folder = root): string[] {
  return readdirSync(folder, { withFileTypes: true })
    .filter((entry) => entry.name !== '.git')
    .flatMap((entry) => {
      const path = join(folder, entry.name);

      return entry.isDirectory() ? walk(root, path) : [relative(root, path)];
    })
    .toSorted();
}

// A backslash at the end of a line continues the command on the next one.
function joinLines(content: string): { text: string; line: number }[] {
  const joined: { text: string; line: number }[] = [];
  let open = false;

  for (const [index, raw] of content.split(/\r?\n/).entries()) {
    const last = joined.at(-1);
    const text = raw.endsWith('\\') ? raw.slice(0, -1) : raw;

    if (open && last) {
      last.text += text;
    } else {
      joined.push({ text, line: index + 1 });
    }

    open = text !== raw;
  }

  return joined;
}

function scanLines(file: string, content: string): Finding[] {
  const extension = extname(file).toLowerCase();
  // A script without an extension starts with a shebang.
  const prose = PROSE.has(extension) && !content.startsWith('#!');
  const shell = SHELL.has(extension) || /^#!.*\b(?:ba|z|da)?sh\b/.test(content);
  const code = [
    ...IN_CODE,
    ...(shell ? [IN_SHELL] : []),
    ...(extension === '.py' ? [IN_PYTHON] : []),
  ];
  const rules = DATA.has(extension)
    ? ANYWHERE
    : [...ANYWHERE, FETCHES_CODE, ...(prose ? IN_PROSE : code)];

  return joinLines(content).flatMap(({ text, line }) => {
    const at = { file, line, text: excerpt(text) };
    const found: Finding[] = [];

    for (const { level, rule, pattern } of rules) {
      if (pattern.test(text)) {
        found.push({ level, rule, ...at });
      }
    }

    if (text.length > LONG_LINE && !DATA.has(extension)) {
      found.push({ level: 'read', rule: 'line too long to review', ...at });
    }

    return found;
  });
}

function lifecycleScripts(file: string, content: string): Finding[] {
  if (basename(file) !== 'package.json') {
    return [];
  }

  let scripts: Record<string, unknown>;

  try {
    scripts = (JSON.parse(content) as { scripts?: Record<string, unknown> }).scripts ?? {};
  } catch {
    return [{ level: 'read', rule: 'package.json is not valid JSON', file, line: 1, text: '' }];
  }

  return LIFECYCLE.filter((name) => name in scripts).map((name) => ({
    level: 'stop',
    rule: 'runs when packages are installed',
    file,
    line: 1,
    text: excerpt(`${name}: ${String(scripts[name])}`),
  }));
}

function scanFile(root: string, file: string): Finding[] | 'unread' {
  const path = join(root, file);
  const whole = { file, line: 0 };

  if (lstatSync(path).isSymbolicLink()) {
    const target = readlinkSync(path);
    const inside = relative(root, resolve(path, '..', target));
    const leaves = isAbsolute(target) || inside === '..' || inside.startsWith(`..${sep}`);

    return [
      {
        level: leaves ? 'stop' : 'read',
        rule: leaves ? 'link to a file outside the skill' : 'link',
        ...whole,
        text: excerpt(target),
      },
    ];
  }

  const found: Finding[] = [];

  if (RUNS_AT_START.has(basename(file))) {
    found.push({ level: 'read', rule: 'can run when the agent starts', ...whole, text: '' });
  }

  if (statSync(path).size > MAX_BYTES) {
    return 'unread';
  }

  const bytes = readFileSync(path);
  const header = bytes.subarray(0, 4).toString('hex');

  if (BINARY_HEADERS.some((magic) => header.startsWith(magic))) {
    return [...found, { level: 'stop', rule: 'compiled program', ...whole, text: '' }];
  }

  if (bytes.includes(0)) {
    const script = SCRIPTS.has(extname(file).toLowerCase()) || header.startsWith('2321');

    return script
      ? [...found, { level: 'stop', rule: 'script with binary data', ...whole, text: '' }]
      : 'unread';
  }

  const content = bytes.toString('utf8');

  return [...found, ...lifecycleScripts(file, content), ...scanLines(file, content)];
}

export function scan(folder: string, only?: Set<string>): Scan {
  const root = resolve(folder);
  const files = walk(root).filter((file) => !only || only.has(file));
  const unread: string[] = [];
  const findings: Finding[] = [];
  const hosts = new Set<string>();

  for (const file of files) {
    const result = scanFile(root, file);

    if (result === 'unread') {
      unread.push(file);
      continue;
    }

    findings.push(...result);

    if (!lstatSync(join(root, file)).isSymbolicLink()) {
      for (const [, host] of readFileSync(join(root, file), 'utf8').matchAll(
        /https?:\/\/([a-z0-9][a-z0-9.-]*\.[a-z]{2,})/gi,
      )) {
        hosts.add((host ?? '').toLowerCase());
      }
    }
  }

  const packages = files.find((file) => file.split(sep).includes('node_modules'));

  if (packages) {
    findings.push({
      level: 'stop',
      rule: 'ships its own node_modules',
      file: packages,
      line: 0,
      text: '',
    });
  }

  return { files: files.length, findings, hosts: [...hosts].toSorted(), unread };
}

const contents = (root: string, file: string) => {
  const path = join(root, file);

  return lstatSync(path).isSymbolicLink()
    ? Buffer.from(`link ${readlinkSync(path)}`)
    : readFileSync(path);
};

export function diff(before: string, after: string): Diff {
  const old = new Set(walk(resolve(before)));
  const next = walk(resolve(after));
  const added = next.filter((file) => !old.has(file));
  const changed = next.filter(
    (file) => old.has(file) && !contents(before, file).equals(contents(after, file)),
  );

  return {
    added,
    changed,
    removed: [...old].filter((file) => !next.includes(file)),
    scan: scan(after, new Set([...added, ...changed])),
  };
}

function print({ files, findings, hosts, unread }: Scan): void {
  for (const level of ['stop', 'read'] as const) {
    const group = new Map<string, Finding[]>();

    for (const finding of findings.filter((candidate) => candidate.level === level)) {
      const key = `${finding.rule}: ${excerpt(finding.file)}`;

      group.set(key, [...(group.get(key) ?? []), finding]);
    }

    console.log(`\n${level.toUpperCase()} (${group.size})`);

    for (const [key, all] of group) {
      const lines = all.map(({ line }) => line).filter(Boolean);
      const more = lines.length > LINES_SHOWN ? ` and ${lines.length - LINES_SHOWN} more` : '';

      console.log(
        `  ${key}${lines.length ? `, line ${lines.slice(0, LINES_SHOWN).join(', ')}` : ''}${more}`,
      );

      if (all[0]?.text) {
        console.log(`    ${all[0].text}`);
      }
    }
  }

  console.log(`\nHosts named: ${hosts.join(', ') || 'none'}`);
  console.log(`Not read (binary or over 2 MB): ${unread.map(excerpt).join(', ') || 'none'}`);
  console.log(
    `Files checked: ${files - unread.length} of ${files}. No finding does not mean safe.`,
  );
}

function main([command, ...folders]: string[]): number {
  const missing = folders.filter(
    (folder) => !statSync(folder, { throwIfNoEntry: false })?.isDirectory(),
  );

  if (missing.length > 0) {
    console.error(`Not a folder: ${missing.join(', ')}`);

    return 2;
  }

  if (command === 'scan' && folders.length > 0) {
    const scans = folders.map((folder) => {
      const result = scan(folder);

      console.log(`${folders.indexOf(folder) ? '\n' : ''}== ${folder}`);
      print(result);

      return result;
    });

    return scans.some(({ findings }) => findings.some(({ level }) => level === 'stop')) ? 1 : 0;
  }

  const [before, after] = folders;

  if (command === 'diff' && before && after && folders.length === 2) {
    const result = diff(before, after);

    for (const kind of ['added', 'changed', 'removed'] as const) {
      console.log(`${kind}: ${result[kind].map(excerpt).join(', ') || 'none'}`);
    }

    print(result.scan);

    return result.scan.findings.some(({ level }) => level === 'stop') ? 1 : 0;
  }

  console.error(
    'Usage: node vet.ts scan <skill-folder>...\n       node vet.ts diff <installed> <new>',
  );

  return 2;
}

if (import.meta.main) {
  process.exitCode = main(process.argv.slice(2));
}
