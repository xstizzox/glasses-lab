import test from 'node:test';
import assert from 'node:assert/strict';
import { getRates, fx } from '../calculator/rates.js';

const seed = getRates();
const tomorrow = new Date(Date.parse(seed.date) + 86400000).toISOString().slice(0, 10);
const fresh = { date: tomorrow, rates: { ...seed.rates, USD: 1.2 } };
const rows = Object.entries(fresh.rates).map(([quote, rate]) => ({
  base: 'EUR', date: tomorrow, quote, rate,
}));

// Each import simulates a fresh launch, retaining the same browser storage.
let visit = 0;
const launch = () => import(`../calculator/rates.js?visit=${++visit}`);

function browser(t, storage = new Map()) {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value) },
  });
  t.after(() => {
    if (descriptor) Object.defineProperty(globalThis, 'localStorage', descriptor);
    else delete globalThis.localStorage;
  });
  t.mock.method(Date, 'now', () => Date.parse(tomorrow));
}

test('bundled ECB quotes work offline for direct, inverse and cross conversions', () => {
  assert.equal(Object.keys(seed.rates).length, 30);
  assert.equal(seed.rates.EUR, 1);
  assert.equal(fx(1, 'EUR', 'GBP'), seed.rates.GBP);
  assert.ok(Math.abs(fx(seed.rates.USD, 'USD', 'EUR') - 1) < 1e-12);
  const jpy = fx(-12.345, 'USD', 'JPY', seed);
  assert.ok(Math.abs(fx(jpy, 'JPY', 'USD', seed) + 12.345) < 1e-12);
  assert.equal(fx(0, 'JPY', 'USD'), 0);
  assert.equal(fx(1, 'USD', 'USD'), 1);
  assert.throws(() => fx(1, 'XYZ', 'USD'), RangeError);
  assert.throws(() => fx(Infinity, 'EUR', 'USD'), RangeError);
  assert.throws(() => fx(Number.MAX_VALUE, 'EUR', 'JPY'), RangeError);
});

test('refresh downloads only the whole ECB table and persists it for offline use', async t => {
  browser(t);
  const request = t.mock.method(globalThis, 'fetch', async () => Response.json(rows));
  const app = await launch();
  assert.deepEqual(app.getRates(), seed);
  assert.equal(request.mock.callCount(), 0);
  assert.deepEqual(await app.refreshRates(), fresh);
  const [url, options] = request.mock.calls[0].arguments;
  assert.equal(url, 'https://api.frankfurter.dev/v2/providers/ecb/rates');
  assert.equal(options.credentials, 'omit');
  assert.equal(options.referrerPolicy, 'no-referrer');
  assert.equal(options.body, undefined);
  assert.equal((await launch()).fx(10, 'EUR', 'USD'), 12);
  assert.equal(request.mock.callCount(), 1);
});

test('invalid cache data falls back to the bundled table', async t => {
  const storage = new Map();
  browser(t, storage);
  for (const data of ['bad JSON', '{}', { ...seed, date: '2099-12-01' },
    { ...seed, date: '2021-01-03' }, { ...seed, date: '2026-02-31' },
    { ...fresh, rates: { ...fresh.rates, USD: '1' } }, { ...fresh, rates: { EUR: 1 } }]) {
    storage.set('calculator:ecb', typeof data === 'string' ? data : JSON.stringify(data));
    assert.deepEqual((await launch()).getRates(), seed);
  }
});

test('a failed or inconsistent response never replaces the latest good table', async t => {
  browser(t);
  const app = await launch();
  let response = Response.json(rows);
  t.mock.method(globalThis, 'fetch', async () => response);
  await app.refreshRates();
  const badRow = change => [{ ...rows[0], ...change }, ...rows.slice(1)];
  for (const bad of [[], {}, rows.slice(0, -1), [...rows, rows[1]], badRow({ rate: 0 }),
    badRow({ base: 'USD' }), badRow({ date: seed.date }), badRow({ rate: -1 }), badRow({ quote: ['EUR'] }),
    rows.map(row => ({ ...row, date: seed.date })), rows.map(row => ({ ...row, date: '2035-13-41' }))]) {
    response = Response.json(bad);
    await assert.rejects(app.refreshRates());
    assert.deepEqual(app.getRates(), fresh);
  }
  response = new Response('', { status: 503 });
  await assert.rejects(app.refreshRates(), /503/);
  assert.deepEqual((await launch()).getRates(), fresh);
});

test('unavailable storage still allows in-memory updates and network failure recovery', async t => {
  browser(t, { get() { throw Error('disabled'); }, set() { throw Error('quota'); } });
  const app = await launch();
  const request = t.mock.method(globalThis, 'fetch', async () => Response.json(rows));
  assert.deepEqual(app.getRates(), seed);
  await app.refreshRates();
  request.mock.mockImplementation(async () => { throw Error('offline'); });
  await assert.rejects(app.refreshRates(), /offline/);
  assert.deepEqual(app.getRates(), fresh);
});
