// Units per EUR. Source: European Central Bank, 16 December 2026.
// https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml
// Keep a dated table in the offline app, even before its first successful refresh.
const bundled = Object.freeze({
  date: '2026-12-16',
  rates: Object.freeze({
    EUR: 1, USD: 1.0704, GBP: 0.83885, JPY: 173.42, CHF: 0.9326,
    AUD: 1.6723, BRL: 6.1585, CAD: 1.5461, CNY: 7.1843, CZK: 24.519,
    DKK: 7.4758, HKD: 8.3858, HUF: 367.48, IDR: 19708.26, ILS: 3.6166,
    INR: 98.5785, ISK: 136.60, KRW: 1446.65, MXN: 21.2630, MYR: 4.4753,
    NOK: 10.8365, NZD: 2.0058, PHP: 68.544, PLN: 4.4683, RON: 5.3471,
    SEK: 11.3685, SGD: 1.3944, THB: 36.383, TRY: 54.8929, ZAR: 18.9176,
  }),
});

// The ECB's own XML has no CORS header. This endpoint serves just the ECB
// reference rates. Always fetch the whole table, never an amount or a pair.
const SOURCE = 'https://api.frankfurter.dev/v2/providers/ecb/rates';
const STORE = 'calculator:ecb';
let latest;

function isRate(value) {
  return Number.isFinite(value) && value > 0;
}

// Don't combine quotes from different days or replace a complete table with
// a broken one. Only copy the currencies supported by the calculator.
function checkedTable({ date, rates }, earliest) {
  const timestamp = Date.parse(date);
  if (typeof date !== 'string' || !Number.isFinite(timestamp) || date < earliest ||
      timestamp > Date.now() || new Date(timestamp).toISOString().slice(0, 10) !== date) {
    throw new Error('Invalid or older rate date');
  }
  if (rates?.EUR !== 1) throw new Error('Expected EUR base');
  const quotes = {};
  for (const code of Object.keys(bundled.rates)) {
    if (!isRate(rates[code])) throw new Error(`Missing or invalid ${code} rate`);
    quotes[code] = rates[code];
  }
  return Object.freeze({ date, rates: Object.freeze(quotes) });
}

export function getRates() {
  if (!latest) {
    try {
      const saved = localStorage.getItem(STORE);
      latest = saved ? checkedTable(JSON.parse(saved), bundled.date) : bundled;
    } catch {
      latest = bundled;
    }
  }
  return latest;
}

// A failed refresh rejects so the UI can report it. The last good table
// remains available through getRates(), including when storage is disabled.
export async function refreshRates() {
  const response = await fetch(SOURCE, {
    cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer',
    signal: AbortSignal.timeout(6000),
  });
  if (!response.ok) throw new Error(`Rate service returned ${response.status}`);
  const rows = await response.json();
  if (!Array.isArray(rows) || !rows.length) throw new Error('No rates');
  const date = rows[0].date;
  const rates = {};
  for (const { base, quote, rate, date: day } of rows) {
    if (base !== 'EUR' || day !== date || typeof quote !== 'string' ||
        !/^[A-Z]{3}$/.test(quote) || Object.hasOwn(rates, quote) || !isRate(rate)) {
      throw new Error('Inconsistent rates');
    }
    rates[quote] = rate;
  }
  rates.EUR ??= 1;
  latest = checkedTable({ date, rates }, getRates().date);
  try {
    localStorage.setItem(STORE, JSON.stringify(latest));
  } catch {
    // The in-memory update is still usable in this session.
  }
  return latest;
}

// Leave rounding to the display so a subsequent calculation keeps precision.
export function fx(amount, from, to, table = getRates()) {
  if (!Number.isFinite(amount)) throw new RangeError('Invalid amount');
  const source = table.rates[from];
  const target = table.rates[to];
  if (!isRate(source) || !isRate(target)) throw new RangeError('Unknown currency');
  const result = amount * (target / source);
  if (!Number.isFinite(result)) throw new RangeError('Result too large');
  return result;
}
