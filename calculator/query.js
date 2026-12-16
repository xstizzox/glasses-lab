import { evaluate, normalise } from './calc.js';
import { groups } from './units.js';
import { getRates } from './rates.js';

// Keep symbols case-sensitive (mW vs MW, Mbps vs MBps). Names can be
// written in either case, in either spelling and in the singular or plural.
const symbols = new Map();
const names = new Map();
function name(text) {
  return text.toLowerCase().replace(/met(?:re|er)s?\b/g, 'meter').replace(/lit(?:re|er)s?\b/g, 'liter')
    .replace(/\b(?:uk|imperial)\b/g, 'imp').replace(/^sq /, 'square ')
    .replace(/\bfeet\b/g, 'foot').replace(/\binches\b/g, 'inch').replace(/ per /g, '/');
}

for (const { id, units } of groups) {
  for (const unit of units) {
    const ref = { id, key: unit.id };
    symbols.set(unit.symbol.normalize('NFKC'), ref);
    if (id === 'dataRate') symbols.set(unit.id, ref);
    const label = name(unit.label);
    names.set(label, ref);
    if (id !== 'temperature') names.set(label.replace(/s(?=\/|$)/, ''), ref);
    if (id === 'dataRate') names.set(label.replace(/\/s$/, '/second'), ref);
  }
}

function readUnit(text) {
  text = text.normalize('NFKC'); // square units, ℃, ℉
  const temperature = text.match(/^(?:°\s*|degrees? )?(c|f|k|celsius|fahrenheit|kelvin)$/i);
  if (temperature) return { id: 'temperature', key: temperature[1][0].toLowerCase() };
  if (/^[a-z]{3}$/i.test(text) && Object.hasOwn(getRates().rates, text.toUpperCase())) {
    return { id: 'fx', key: text.toUpperCase() };
  }
  if (/^(€|euros?)$/i.test(text)) return { id: 'fx', key: 'EUR' };
  if (/^us dollars?$/i.test(text)) return { id: 'fx', key: 'USD' };
  if (/^(?:dubai|uae|(?:dubai|uae|emirati) dirhams?)$/i.test(text)) return { id: 'fx', key: 'AED' };
  const symbol = text.replace(/^lbs?$/i, 'lb').replace(/^kg$/i, 'kg').replace(/^l$/, 'L').replace(/^ml$/, 'mL');
  return symbols.get(symbol) ?? names.get(name(text));
}

// Only consume a complete conversion. Leave ordinary sums to the pencil.
export function parseConversion(text) {
  if (typeof text !== 'string' || text.length > 200) return null;
  const query = text.trim().replace(/\s+/g, ' ')
    .replace(/^convert /i, '').replace(/[?!.]$/, '');

  // "in" may be the source, separator or target in an inch conversion.
  for (const match of query.matchAll(/\b(?:to|in)\b|→|->/gi)) {
    const target = readUnit(query.slice(match.index + match[0].length).trim());
    if (!target) continue;
    const left = query.slice(0, match.index).trim();
    for (let i = 1; i < left.length; i++) {
      if (!/[\d )%]/.test(left[i - 1]) || left[i] === ' ') continue;
      const source = readUnit(left.slice(i));
      if (source?.id !== target.id || source.key === target.key) continue;
      const input = left.slice(0, i).trim();
      if (/[,.]{2}|[=!?]$/.test(input)) continue;
      const expr = normalise(input);
      if (!expr) continue;
      const amount = evaluate(expr);
      if (amount.ok) return { amount: amount.value, id: source.id, from: source.key, to: target.key };
    }
  }
  return null;
}
