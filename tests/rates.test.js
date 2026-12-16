import test from 'node:test';
import assert from 'node:assert/strict';
import { getRates, fx } from '../calculator/rates.js';

const seed = getRates();
const tomorrow = new Date(Date.parse(seed.date) + 86400000).toISOString().slice(0, 10);
const fresh = { date: tomorrow, rates: { ...seed.rates, EUR: 0.9 } };
const rows = Object.entries(fresh.rates).map(([quote, rate]) => ({
  base: 'USD', date: tomorrow, quote, rate,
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

test('154 bundled currencies work offline for direct, inverse and cross conversions', () => {
  const codes = Object.keys(seed.rates);
  assert.equal(codes.length, 154);
  assert.deepEqual(codes.slice(0, 2), ['EUR', 'USD']);
  assert.equal(seed.rates.USD, 1);
  assert.equal(fx(1, 'USD', 'AED'), 3.6725);
  for (const code of ['AED', 'RUB', 'SVC', 'XCG', 'ZWG', 'VES', 'KPW']) assert.ok(codes.includes(code));
  for (const code of ['BTC', 'XAU', 'XDR', 'ANG', 'CNH']) assert.ok(!codes.includes(code));
  for (const code of codes) {
    const converted = fx(-12.345, 'EUR', code, seed);
    assert.ok(Math.abs(fx(converted, code, 'EUR', seed) + 12.345) < 1e-12, code);
  }
  assert.equal(fx(0, 'JPY', 'USD'), 0);
  assert.equal(fx(1, 'USD', 'USD'), 1);
  assert.throws(() => fx(1, 'XYZ', 'USD'), RangeError);
  assert.throws(() => fx(Infinity, 'EUR', 'USD'), RangeError);
  assert.throws(() => fx(Number.MAX_VALUE, 'EUR', 'JPY'), RangeError);
});

test('refresh downloads one whole table, ignores unrelated assets and persists it offline', async t => {
  browser(t);
  const ignored = ['BTC', 'XAU', 'XDR', 'ANG'].map(quote => ({ base: 'USD', quote, date: '2021-01-02', rate: 1 }));
  const request = t.mock.method(globalThis, 'fetch', async () => Response.json([...ignored, ...rows]));
  const app = await launch();
  assert.deepEqual(app.getRates(), seed);
  assert.equal(request.mock.callCount(), 0);
  assert.deepEqual(await app.refreshRates(), fresh);
  const [url, options] = request.mock.calls[0].arguments;
  assert.equal(url, 'https://api.frankfurter.dev/v2/rates?base=USD');
  assert.equal(options.credentials, 'omit');
  assert.equal(options.referrerPolicy, 'no-referrer');
  assert.equal(options.body, undefined);
  assert.equal((await launch()).fx(10, 'USD', 'EUR'), 9);
  assert.equal(request.mock.callCount(), 1);
});

test('invalid cache data falls back to the bundled table', async t => {
  const storage = new Map();
  browser(t, storage);
  for (const data of ['bad JSON', '{}', { ...seed, date: '2099-12-01' },
    { ...seed, date: '2021-01-03' }, { ...seed, date: '2026-02-31' },
    { ...fresh, rates: { ...fresh.rates, USD: '1' } }, { ...fresh, rates: { EUR: 1 } }]) {
    storage.set('calculator:frankfurter:USD', typeof data === 'string' ? data : JSON.stringify(data));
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
    badRow({ base: 'EUR' }), badRow({ date: seed.date }), badRow({ rate: -1 }), badRow({ quote: ['EUR'] }),
    rows.map(row => ({ ...row, date: seed.date })), rows.map(row => ({ ...row, date: '2035-13-41' }))]) {
    response = Response.json(bad);
    await assert.rejects(app.refreshRates());
    assert.deepEqual(app.getRates(), fresh);
  }
  response = new Response('', { status: 503 });
  await assert.rejects(app.refreshRates(), /503/);
  assert.deepEqual((await launch()).getRates(), fresh);
});

test('Saturday updates retry Friday once and only use Friday prices', async t => {
  browser(t);
  Date.now.mock.mockImplementation(() => Date.parse('2026-12-19T13:00:00Z'));
  const app = await launch();
  const mixed = rows.map(row => ({ ...row, date: row.quote === 'USD' ? '2026-12-18' : '2026-12-19' }));
  const friday = rows.map(row => ({ ...row, date: '2026-12-18', rate: row.quote === 'EUR' ? 0.91 : row.rate }));
  const request = t.mock.method(globalThis, 'fetch', async url => Response.json(url.includes('&date=') ? friday : mixed));
  const result = await app.refreshRates();
  assert.equal(result.date, '2026-12-18');
  assert.equal(result.rates.EUR, 0.91);
  assert.equal(request.mock.callCount(), 2);
  const [first, second] = request.mock.calls;
  assert.equal(second.arguments[0], 'https://api.frankfurter.dev/v2/rates?base=USD&date=2026-12-18');
  assert.equal(second.arguments[1].signal, first.arguments[1].signal);
  assert.deepEqual((await launch()).getRates(), result);
});

test('a mixed weekend retry that also has mixed dates stops there and keeps the snapshot', async t => {
  browser(t);
  Date.now.mock.mockImplementation(() => Date.parse('2026-12-20T13:00:00Z'));
  const app = await launch();
  const weekend = rows.map(row => ({ ...row, date: row.quote === 'JPY' ? '2026-12-19' : '2026-12-20' }));
  const request = t.mock.method(globalThis, 'fetch', async () => Response.json(weekend));
  await assert.rejects(app.refreshRates(), /common rate date/);
  assert.equal(request.mock.callCount(), 2);
  assert.match(request.mock.calls[1].arguments[0], /date=2026-12-18$/);
  assert.deepEqual(app.getRates(), seed);
  Date.now.mock.mockImplementation(() => Date.parse('2026-12-28T13:00:00Z'));
  await assert.rejects(app.refreshRates(), /recent common rate date/);
  assert.equal(request.mock.callCount(), 3);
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
