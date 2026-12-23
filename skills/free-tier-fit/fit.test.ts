import assert from 'node:assert/strict';
import { test } from 'node:test';

import { breaks, checkSpec, cost, report, type Spec } from './fit.ts';

const host = {
  name: 'Host',
  source: 'https://host.example/pricing',
  checked: '2026-12-01',
  freeAllowed: true,
  limits: [{ metric: 'requests', per: 'day' as const, free: 100_000, atLimit: 'error page' }],
  paid: { base: 5, metrics: { requests: { included: 1_000_000, price: 0.3, per: 1_000_000 } } },
};
const database = {
  name: 'Database',
  source: 'https://db.example/pricing',
  checked: '2026-12-01',
  freeAllowed: true,
  limits: [{ metric: 'storageMB', per: 'total' as const, free: 500, atLimit: 'read only' }],
  traps: ['pauses after 7 idle days'],
  paid: { base: 25 },
};
const spec: Spec = {
  users: [10_000, 100],
  peakDay: 3,
  usage: { requests: { perUser: 300 }, storageMB: { perUser: 0.5, fixed: 100 } },
  services: [host, database],
};

test('limits are ordered by the users that still fit', () => {
  // 100,000 a day over (300 a month / 30 days x 3 on the busiest day) = 3,333. (500 - 100) / 0.5 = 800.
  assert.deepEqual(
    breaks(spec).map(({ service, users }) => [service, users]),
    [
      ['Database', 800],
      ['Host', 3333],
    ],
  );
});

test('the count that fits is free and one more user is not', () => {
  assert.equal(cost(spec, host, 3333), 0);
  // 200 requests over the included million.
  assert.equal(cost(spec, host, 3334), 5.00006);
  assert.equal(cost(spec, database, 800), 0);
  assert.equal(cost(spec, database, 801), 25);
});

test('a paid plan charges only what is over the included amount', () => {
  // 10,000 users make 3,000,000 requests: 5 + 2 x 0.30.
  assert.equal(cost(spec, host, 10_000), 5.6);
});

test('a free plan that forbids the product costs money from the first user', () => {
  assert.equal(cost(spec, { ...host, freeAllowed: false }, 1), 5);
});

test('fixed use can break a limit with no users, and unused metrics never break', () => {
  const usage = { requests: { perUser: 0 }, storageMB: { perUser: 0.5, fixed: 600 } };

  assert.deepEqual(
    breaks({ ...spec, usage }).map(({ users }) => users),
    [0, Infinity],
  );
});

test('the report totals the cost, keeps the traps and asks for fresh numbers', () => {
  const text = report(spec, new Date('2027-01-15'));

  assert.match(text, /Service +100 users +10,000 users/);
  assert.match(text, /Total +\$0\.00 +\$30\.60/);
  assert.match(text, /Database: pauses after 7 idle days/);
  assert.match(text, /over 30 days old: Host, Database/);
  assert.doesNotMatch(report(spec, new Date('2026-12-20')), /days old/);
});

test('a valid spec has no problems, a bad one lists them all', () => {
  assert.deepEqual(checkSpec(spec), []);
  assert.deepEqual(checkSpec([]), ['the file must hold one object']);
  assert.deepEqual(
    checkSpec({
      users: [0],
      peakDay: 0.5,
      usage: { requests: { perUser: -1 } },
      services: [
        {
          name: 'Host',
          source: 'a blog',
          checked: 'today',
          limits: [{ metric: 'emails', per: 'week', free: 1 }],
          paid: {},
        },
      ],
    }),
    [
      'users: a list of user counts above 0',
      'peakDay: busiest day divided by an average day, 1 or more',
      'usage.requests: perUser (and fixed, if any) must be 0 or more',
      'Host: source must be the https page the numbers come from',
      'Host: checked must be the date you read the page, YYYY-MM-DD',
      'Host: freeAllowed must say if the free plan permits this product',
      'Host: no usage for "emails"',
      'Host: emails per must be day, month or total',
      'Host: emails atLimit must say what happens at the limit',
      'Host: paid.base must be the monthly price of the first paid plan',
    ],
  );
});
