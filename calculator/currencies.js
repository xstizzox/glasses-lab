// Travel groupings for the picker. Each supported code belongs to one region.
// A long list gets two labelled ranges, keeping every grid at five rows or less.
export const regions = [
  ['europe', 'Europe', 'ALL BAM BYN CHF CZK DKK EUR GBP GIP HUF ISK MDL MKD NOK PLN RON RSD RUB SEK UAH'],
  ['middle', 'Middle East', 'AED BHD ILS IQD IRR JOD KWD LBP OMR QAR SAR SYP TRY YER'],
  ['asia', 'Asia', 'AFN AMD AZN BDT BND BTN CNY GEL HKD IDR INR JPY KGS KHR KPW KRW KZT LAK LKR MMK MNT MOP MVR MYR NPR PHP PKR SGD THB TJS TMT TWD UZS VND'],
  ['americas', 'Americas', 'ARS AWG BBD BMD BOB BRL BSD BZD CAD CLP COP CRC CUP DOP FKP GTQ GYD HNL HTG JMD KYD MXN NIO PAB PEN PYG SRD SVC TTD USD UYU VES XCD XCG'],
  ['africa', 'Africa', 'AOA BIF BWP CDF CVE DJF DZD EGP ERN ETB GHS GMD GNF KES KMF LRD LSL LYD MAD MGA MRU MUR MWK MZN NAD NGN RWF SCR SDG SHP SLE SOS SSP STN SZL TND TZS UGX XAF XOF ZAR ZMW ZWG'],
  ['oceania', 'Oceania', 'AUD FJD NZD PGK SBD TOP VUV WST XPF'],
].map(([id,title,list]) => {
  const codes = list.split(' ');
  const mid = Math.ceil(codes.length / 2);
  return {id,title, ranges:codes.length <= 25 ? [codes] : [codes.slice(0,mid),codes.slice(mid)]};
});

// Keep the first row fixed. The second includes the current pair and pinned
// currencies without needing to record a separate history of travel or amounts.
export function quickCodes(prefs) {
  const pair = prefs.pairs.fx;
  const pinned = prefs.pins.filter(p => p.id === 'fx').flatMap(p => [p.from,p.to]);
  return [...new Set([
    'EUR','USD','AED','GBP','CHF', pair.from, pair.to, ...pinned,
    'JPY','CAD','AUD','INR','TRY',
  ])].slice(0,10);
}

const names = Intl.DisplayNames && new Intl.DisplayNames('en', {type:'currency'});
// Some versions of Chromium still know these currencies only by their codes.
const labels = {
  AED:'UAE Dirham · Dubai', XCG:'Caribbean Guilder', ZWG:'Zimbabwe Gold',
  SLE:'Sierra Leonean Leone',
};
export function currencyName(code) {
  return labels[code] || names?.of(code) || code;
}

// ISO 4217 minor units. Browser defaults can differ for currencies like IQD.
const whole = new Set('BIF CLP DJF GNF ISK JPY KMF KRW PYG RWF UGX VND VUV XAF XOF XPF'.split(' '));
const thousandths = new Set('BHD IQD JOD KWD LYD OMR TND'.split(' '));
const moneyFormat = digits => new Intl.NumberFormat('en-US', {
  minimumFractionDigits:digits, maximumFractionDigits:digits,
});
const moneyFormats = {0:moneyFormat(0), 2:moneyFormat(2), 3:moneyFormat(3)};
export function currencyAmount(amount, code) {
  if (Math.abs(amount) >= 1e10) return amount.toExponential(5);
  const digits = whole.has(code) ? 0 : thousandths.has(code) ? 3 : 2;
  const rounded = moneyFormats[digits].format(Number(amount.toPrecision(14)));
  // Keep tiny conversions readable even below the smallest denomination.
  if (amount !== 0 && Number(rounded) === 0) return String(Number(amount.toPrecision(6)));
  return rounded;
}
