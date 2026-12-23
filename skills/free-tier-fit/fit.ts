import { readFileSync } from 'node:fs';

type Per = 'day' | 'month' | 'total';
type Paid = {
  base: number;
  metrics?: Record<string, { included?: number; price: number; per: number }>;
};
type Service = {
  name: string;
  source: string;
  checked: string;
  freeAllowed: boolean;
  limits: { metric: string; per: Per; free: number; atLimit: string }[];
  traps?: string[];
  paid: Paid;
};
export type Spec = {
  users: number[];
  peakDay: number;
  usage: Record<string, { perUser: number; fixed?: number }>;
  services: Service[];
};
export type Break = {
  service: string;
  metric: string;
  per: Per;
  free: number;
  users: number;
  atLimit: string;
};

const DAYS = 30;
const STALE_DAYS = 30;
const DAY_MS = 86_400_000;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isAmount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0;
const isText = (value: unknown): value is string =>
  typeof value === 'string' && value.trim() !== '';

export function checkSpec(spec: unknown): string[] {
  if (!isRecord(spec)) {
    return ['the file must hold one object'];
  }

  const problems: string[] = [];
  const need = (ok: boolean, message: string) => {
    if (!ok) {
      problems.push(message);
    }
  };
  const { users, peakDay, usage, services } = spec;

  need(
    Array.isArray(users) && users.length > 0 && users.every((n) => isAmount(n) && n > 0),
    'users: a list of user counts above 0',
  );
  need(
    isAmount(peakDay) && peakDay >= 1,
    'peakDay: busiest day divided by an average day, 1 or more',
  );
  need(isRecord(usage), 'usage: an object of metrics');

  const metrics = isRecord(usage) ? usage : {};

  for (const [metric, value] of Object.entries(metrics)) {
    need(
      isRecord(value) &&
        isAmount(value.perUser) &&
        (value.fixed === undefined || isAmount(value.fixed)),
      `usage.${metric}: perUser (and fixed, if any) must be 0 or more`,
    );
  }

  if (!Array.isArray(services) || services.length === 0) {
    return [...problems, 'services: a list with at least one service'];
  }

  for (const [index, service] of services.entries()) {
    if (!isRecord(service)) {
      problems.push(`services[${index}]: must be an object`);
      continue;
    }

    const at = isText(service.name) ? service.name : `services[${index}]`;

    need(isText(service.name), `${at}: name is missing`);
    need(
      isText(service.source) && service.source.startsWith('https://'),
      `${at}: source must be the https page the numbers come from`,
    );
    need(
      isText(service.checked) &&
        /^\d{4}-\d{2}-\d{2}$/.test(service.checked) &&
        !Number.isNaN(Date.parse(service.checked)),
      `${at}: checked must be the date you read the page, YYYY-MM-DD`,
    );
    need(
      typeof service.freeAllowed === 'boolean',
      `${at}: freeAllowed must say if the free plan permits this product`,
    );

    const limits = Array.isArray(service.limits) ? service.limits : [];

    need(Array.isArray(service.limits), `${at}: limits must be a list`);

    for (const limit of limits) {
      if (!isRecord(limit) || !isText(limit.metric)) {
        problems.push(`${at}: each limit needs a metric`);
        continue;
      }

      need(limit.metric in metrics, `${at}: no usage for "${limit.metric}"`);
      need(
        limit.per === 'day' || limit.per === 'month' || limit.per === 'total',
        `${at}: ${limit.metric} per must be day, month or total`,
      );
      need(isAmount(limit.free), `${at}: ${limit.metric} free must be 0 or more`);
      need(
        isText(limit.atLimit),
        `${at}: ${limit.metric} atLimit must say what happens at the limit`,
      );
    }

    const { paid } = service;

    if (!isRecord(paid) || !isAmount(paid.base)) {
      problems.push(`${at}: paid.base must be the monthly price of the first paid plan`);
      continue;
    }

    for (const [metric, rate] of Object.entries(isRecord(paid.metrics) ? paid.metrics : {})) {
      need(metric in metrics, `${at}: no usage for paid "${metric}"`);
      need(
        isRecord(rate) &&
          isAmount(rate.price) &&
          isAmount(rate.per) &&
          rate.per > 0 &&
          (rate.included === undefined || isAmount(rate.included)),
        `${at}: paid ${metric} needs price, per and, if any, included`,
      );
    }
  }

  return problems;
}

const ofMetric = (spec: Spec, metric: string) => spec.usage[metric] ?? { perUser: 0 };

const monthly = (spec: Spec, metric: string, users: number) => {
  const { perUser, fixed = 0 } = ofMetric(spec, metric);

  return perUser * users + fixed;
};

// A daily cap is hit on the busiest day, not on the average one.
const share = (spec: Spec, per: Per) => (per === 'day' ? spec.peakDay / DAYS : 1);

export function breaks(spec: Spec): Break[] {
  return spec.services
    .flatMap(({ name, limits }) =>
      limits.map(({ metric, per, free, atLimit }) => {
        const { perUser, fixed = 0 } = ofMetric(spec, metric);
        const room = free / share(spec, per) - fixed;
        const fits = perUser === 0 ? Infinity : Math.floor(room / perUser);

        return { service: name, metric, per, free, users: room < 0 ? 0 : fits, atLimit };
      }),
    )
    .toSorted((a, b) => a.users - b.users);
}

export function cost(spec: Spec, service: Service, users: number): number {
  const fits = service.limits.every(
    ({ metric, per, free }) => monthly(spec, metric, users) * share(spec, per) <= free,
  );

  if (service.freeAllowed && fits) {
    return 0;
  }

  return Object.entries(service.paid.metrics ?? {}).reduce(
    (sum, [metric, { included = 0, price, per }]) =>
      sum + (Math.max(0, monthly(spec, metric, users) - included) / per) * price,
    service.paid.base,
  );
}

const count = (n: number) => (n === Infinity ? 'never' : n.toLocaleString('en-US'));
const money = (n: number) => `$${n.toFixed(2)}`;

function table(rows: string[][]): string {
  const widths = (rows[0] ?? []).map((_, column) =>
    Math.max(...rows.map((row) => (row[column] ?? '').length)),
  );

  return rows
    .map((row) =>
      row
        .map((cell, column) => cell.padEnd(widths[column] ?? 0))
        .join('  ')
        .trimEnd(),
    )
    .join('\n');
}

export function report(spec: Spec, today = new Date()): string {
  const all = breaks(spec);
  const users = spec.users.toSorted((a, b) => a - b);
  const costs = spec.services.map((service) => users.map((n) => cost(spec, service, n)));
  const blocked = spec.services.filter(({ freeAllowed }) => !freeAllowed);
  const stale = spec.services.filter(
    ({ checked }) => today.getTime() - Date.parse(checked) > STALE_DAYS * DAY_MS,
  );
  const lines = [
    'Free limits, first to break first',
    table([
      ['Users that fit', 'Service', 'Limit', 'At the limit'],
      ...all.map((item) => [
        count(item.users),
        item.service,
        `${count(item.free)} ${item.metric} ${item.per === 'total' ? 'in total' : `a ${item.per}`}`,
        item.atLimit,
      ]),
    ]),
    '',
    'Cost a month',
    table([
      ['Service', ...users.map((n) => `${count(n)} users`)],
      ...spec.services.map(({ name }, index) => [name, ...(costs[index] ?? []).map(money)]),
      [
        'Total',
        ...users.map((_, column) => money(costs.reduce((sum, row) => sum + (row[column] ?? 0), 0))),
      ],
    ]),
  ];

  if (blocked.length > 0) {
    lines.push(
      '',
      `Free plan not allowed for this product: ${blocked.map(({ name }) => name).join(', ')}`,
    );
  }

  const traps = spec.services.flatMap(({ name, traps: list = [] }) =>
    list.map((trap) => `- ${name}: ${trap}`),
  );

  if (traps.length > 0) {
    lines.push('', 'Not a matter of users', ...traps);
  }

  lines.push(
    '',
    'Sources',
    ...spec.services.map(({ name, source, checked }) => `- ${name}: ${source} (${checked})`),
  );

  if (stale.length > 0) {
    lines.push(
      '',
      `Read these pages again, the numbers are over ${STALE_DAYS} days old: ${stale.map(({ name }) => name).join(', ')}`,
    );
  }

  return lines.join('\n');
}

function main([file]: string[]): number {
  if (!file) {
    console.error('Usage: node fit.ts stack.json');

    return 2;
  }

  const spec: unknown = JSON.parse(readFileSync(file, 'utf8'));
  const problems = checkSpec(spec);

  if (problems.length > 0) {
    console.error(problems.map((problem) => `- ${problem}`).join('\n'));

    return 1;
  }

  console.log(report(spec as Spec));

  return 0;
}

if (import.meta.main) {
  process.exitCode = main(process.argv.slice(2));
}
