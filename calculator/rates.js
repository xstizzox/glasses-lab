// Frankfurter blended reference rates, units per USD. https://frankfurter.dev/
// The bundled table also defines the supported ISO currencies, excluding
// metals, funds and virtual assets. Amounts and chosen pairs stay on device.
const SOURCE = 'https://api.frankfurter.dev/v2/rates?base=USD';
const STORE = 'calculator:frankfurter:USD';
const bundled = Object.freeze({
  date: '2026-12-16',
  rates: Object.freeze({
    EUR: 0.93057, USD: 1, GBP: 0.77888, JPY: 161.96, CHF: 0.86812, AED: 3.6725,
    AFN: 66.911, ALL: 83.2, AMD: 359.35, AOA: 918.64, ARS: 1626.34, AUD: 1.5526,
    AWG: 1.7901, AZN: 1.7002, BAM: 1.82, BBD: 2, BDT: 124.87, BHD: 0.376,
    BIF: 3013.65, BMD: 1, BND: 1.3004, BOB: 11.8645, BRL: 5.7735, BSD: 1.0084,
    BTN: 91.96, BWP: 14.1746, BYN: 3.0315, BZD: 2, CAD: 1.4417, CDF: 2286.88,
    CLP: 1021.71, CNY: 6.6949, COP: 3505.64, CRC: 442.29, CUP: 24, CVE: 102.61,
    CZK: 22.832, DJF: 177.55, DKK: 6.9602, DOP: 62.271, DZD: 139.67, EGP: 54.247,
    ERN: 15.1771, ETB: 162.42, FJD: 2.3275, FKP: 0.77888, GEL: 2.5864, GHS: 11.9122,
    GIP: 0.7889, GMD: 73.946, GNF: 8895, GTQ: 7.6547, GYD: 211.07, HKD: 7.839,
    HNL: 26.883, HTG: 131.01, HUF: 342.84, IDR: 18406, ILS: 3.3702, INR: 91.96,
    IQD: 1515.64, IRR: 2023733, ISK: 127.36, JMD: 158.31, JOD: 0.709, KES: 130.14,
    KGS: 87.48, KHR: 4073.99, KMF: 458.47, KPW: 130.01, KRW: 1343.36, KWD: 0.31156,
    KYD: 0.83718, KZT: 467.29, LAK: 22467, LBP: 89596, LKR: 333.17, LRD: 161.58,
    LSL: 17.6695, LYD: 6.5202, MAD: 10.2712, MDL: 18.6284, MGA: 4604.35, MKD: 57.28,
    MMK: 2098.36, MNT: 3612.83, MOP: 8.0741, MRU: 40.794, MUR: 47.096, MVR: 15.4065,
    MWK: 1733.49, MXN: 19.8631, MYR: 4.1779, MZN: 63.716, NAD: 17.655, NGN: 1395.64,
    NIO: 36.624, NOK: 10.0884, NPR: 147.34, NZD: 1.8671, OMR: 0.3845, PAB: 1,
    PEN: 3.4734, PGK: 4.542, PHP: 64.02, PKR: 276.93, PLN: 4.1598, PYG: 6282,
    QAR: 3.64, RON: 4.9843, RSD: 109.75, RUB: 83.09, RWF: 1476.57, SAR: 3.75,
    SBD: 8.207, SCR: 14.4822, SDG: 600.17, SEK: 10.555, SGD: 1.3004, SHP: 0.77888,
    SLE: 23.261, SOS: 570.93, SRD: 37.523, SSP: 6051, STN: 22.799, SVC: 8.7529,
    SYP: 121.92, SZL: 17.6426, THB: 33.975, TJS: 9.2747, TMT: 3.5, TND: 3.1004,
    TOP: 2.4799, TRY: 51.256, TTD: 6.7541, TWD: 33.106, TZS: 2704.73, UAH: 45.33,
    UGX: 4348.72, UYU: 41.661, UZS: 12212, VES: 939.86, VND: 26044, VUV: 122.33,
    WST: 2.8376, XAF: 610.41, XCD: 2.7292, XCG: 1.7984, XOF: 610.41, XPF: 111.3,
    YER: 236.44, ZAR: 17.5972, ZMW: 21.792, ZWG: 26.657,
  }),
});

let latest;

function isRate(value) {
  return Number.isFinite(value) && value > 0;
}

function checkDate(date, earliest) {
  const timestamp = Date.parse(date);
  if (typeof date !== 'string' || !Number.isFinite(timestamp) || date < earliest ||
      timestamp > Date.now() || new Date(timestamp).toISOString().slice(0, 10) !== date) {
    throw new Error('Invalid or older rate date');
  }
}

function checkedTable({ date, rates }, earliest) {
  checkDate(date, earliest);
  if (rates?.USD !== 1) throw new Error('Expected USD base');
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

async function download(signal, asOf) {
  const response = await fetch(asOf ? `${SOURCE}&date=${asOf}` : SOURCE, {
    cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer', signal,
  });
  if (!response.ok) throw new Error(`Rate service returned ${response.status}`);
  const rows = await response.json();
  if (!Array.isArray(rows) || !rows.length) throw new Error('No rates');
  const dates = new Set();
  const rates = {};
  for (const { base, quote, rate, date } of rows) {
    if (typeof quote !== 'string' || !Object.hasOwn(bundled.rates, quote)) continue;
    if (base !== 'USD' || Object.hasOwn(rates, quote) || !isRate(rate)) {
      throw new Error('Inconsistent rates');
    }
    dates.add(date);
    rates[quote] = rate;
  }
  rates.USD ??= 1;
  const earliest = getRates().date;
  for (const date of dates) checkDate(date, earliest);
  const first = [...dates].sort()[0];
  if (asOf && (dates.size !== 1 || first !== asOf)) throw new Error('No common rate date');
  if (dates.size === 1) return checkedTable({ date: first, rates }, earliest);

  // Weekend updates can contain several dates. Discard all those prices and
  // retry once for the last common business day, sharing the original timeout.
  if (!first || Object.keys(rates).length !== Object.keys(bundled.rates).length || rates.USD !== 1) {
    throw new Error('Incomplete table');
  }
  const previous = new Date(first);
  const day = previous.getUTCDay();
  if (day === 6 || day === 0) previous.setUTCDate(previous.getUTCDate() - (day === 6 ? 1 : 2));
  const retryDate = previous.toISOString().slice(0, 10);
  const weekAgo = new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10);
  if (retryDate < earliest || retryDate < weekAgo) throw new Error('No recent common rate date');
  return download(signal, retryDate);
}

// A failed refresh rejects so the UI can report it. The last good table
// remains available through getRates(), including when storage is disabled.
export async function refreshRates() {
  latest = await download(AbortSignal.timeout(6000));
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
