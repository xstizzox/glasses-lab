// Markup is built only from the fixed catalogues, verified settings and numbers.
// User-entered text is always written via textContent in app.js.
import { format } from './calc.js';
import { groups, convert } from './units.js';
import { getRates, fx } from './rates.js';
import { regions, quickCodes, currencyAmount } from './currencies.js';
import { science, trade } from './tools.js';

const currency = {
  title: 'Currency', id: 'fx',
  units: Object.keys(getRates().rates).map(id => ({ id, symbol: id, label: id })),
};
export const catalogue = [...groups, currency];
export const group = id => catalogue.find(g => g.id === id);
const unit = (id, code) => group(id)?.units.find(u => u.id === code);
export const pairName = p => unit(p.id,p.from).symbol + ' → ' + unit(p.id,p.to).symbol;
export const deals = [
  ['discount', 'Discount', 'Sale price', 25],
  ['tax-add', 'Add tax', 'Total with tax', 19],
  ['tax-remove', 'Remove tax', 'Before tax', 19],
  ['tip', 'Add tip', 'Total with tip', 15],
  ['split', 'Split bill', 'Per person', 0],
  ['share', 'Percent of', 'Share', 20],
  ['markup', 'Markup', 'Selling price', 20],
  ['margin', 'Margin', 'Selling price', 20],
];
export const pairKey = ({id, from, to}) => [id, from, to].join('/');
const validPair = p => p && p.from !== p.to && unit(p.id, p.from) && unit(p.id, p.to);
export function settings(raw) {
  const valid = Array.isArray(raw?.pins) ? raw.pins.filter(validPair).slice(0, 4) : null;
  const pairs = {};
  for (const {id, units} of catalogue) {
    const saved = raw?.pairs?.[id];
    pairs[id] = validPair(saved) && saved.id === id
      ? {id, from:saved.from, to:saved.to}
      : {id, from:units[0].id, to:units[1].id};
  }
  return {
    private: raw?.private === true,
    sound: raw?.sound === true,
    unit: groups.some(g => g.id === raw?.unit) ? raw.unit : groups[0].id,
    pairs,
    pins: valid?.map(({id,from,to}) => ({id,from,to})) ??
      [pairs.temperature, pairs.length, pairs.fx].map(p => ({...p})),
  };
}

function valueOf(amount, pair) {
  const {id, from, to} = pair;
  return id === 'fx' ? fx(amount, from, to) : convert(amount, id, from, to);
}
export function outcome(s) {
  if (s.page === 'deals') return trade(s.deal, s.amount, s.percents[s.deal], s.people);
  return {result:valueOf(s.amount, s.prefs.pairs[s.page === 'fx' ? 'fx' : s.prefs.unit])};
}
const money = new Intl.NumberFormat('en-US', {useGrouping:false, minimumFractionDigits:2, maximumFractionDigits:2});
function price(n) {
  return Math.abs(n) < 1e10 && (n === 0 || Math.abs(n) >= .005) ? money.format(format(n)) : format(n);
}
function reading(n, id) {
  const compact = id === 'temperature' && Math.abs(n) >= .01
    ? Number(money.format(format(n))) : Number(n.toPrecision(7));
  if (!Number.isFinite(compact)) return format(n);
  return (compact === Number(format(n)) ? '' : '≈ ') + compact;
}
const button = (action, text, cls = '', opts = '') =>
  `<button data-action="${action}" class="${cls}" ${opts}>${text}</button>`;
const grid = (cols, items, cls = '') =>
  `<div class="grid ${cls}" style="--columns:${cols}">${items.join('')}</div>`;
const foot = text => `<p class="foot">${text}</p>`;
const layout = (title, body, extra = '') =>
  `<header>${button('back', '‹ Back', 'plain')}<h1>${title}</h1>${extra}</header><div class="stack">${body}</div>`;
const cycle = label => grid(3, [
  button('previous','‹','big accent','aria-label="Previous category"'),
  button('cycle',label,'accent'),
  button('next','›','big accent','aria-label="Next category"'),
], 'categories');
const readout = (a, b, c, error = '') =>
  `<div class="result" aria-live="polite">
    <p class="sub fit">${a}</p>
    <p class="value fit ${error ? 'error' : ''}">${error || b}</p>
    <p class="detail fit">${c}</p></div>`;
const applyRow = error => grid(2, [
  button('edit-amount', 'Edit amount'),
  button('use', 'Use result', 'primary', error ? 'disabled' : ''),
]);
function compute(s) {
  try { return outcome(s); } catch (e) { return {error:e.message}; }
}
const rateInfo = s => `Frankfurter · ${getRates().date} · ${s.refresh}`;

function converter(s) {
  const forex = s.page === 'fx';
  const g = group(forex ? 'fx' : s.prefs.unit);
  const p = s.prefs.pairs[g.id];
  const a = unit(p.id, p.from), b = unit(p.id, p.to);
  const pinned = s.prefs.pins.some(x => pairKey(x) === pairKey(p));
  const {result, error} = compute(s);
  const value = error ? '' : forex ? '≈ ' + currencyAmount(result,p.to) : reading(result,p.id);
  const control = forex ? button('refresh', rateInfo(s) + '  ↻', 'accent cycle refresh') : cycle(g.title);
  const detail = forex ? `1 ${a.symbol} ≈ ${Number(fx(1,p.from,p.to).toPrecision(6))} ${b.symbol}`
    : `${a.label}  →  ${b.label}`;
  return layout(forex ? 'Currency' : 'Units',
    control +
    readout(`${format(s.amount)} ${a.symbol}`, `${value} ${b.symbol}`, detail, error) +
    grid(3, [
      button('from', `<small>From</small>${a.symbol}`, 'pair tall'),
      button('swap', '⇄', 'reverse', 'aria-label="Swap units"'),
      button('to', `<small>To</small>${b.symbol}`, 'pair tall'),
    ], 'switch') +
    applyRow(error) + foot(s.notice || (forex ? 'Reference rates · Tap the date to refresh' : 'Select the category name to see all units')),
    button('pin', pinned ? '★ Pinned' : '☆ Pin', pinned ? 'accent' : ''));
}

function shopping(s) {
  const [,name,caption] = deals.find(([id]) => id === s.deal);
  const {result,detail,detailLabel,error} = compute(s);
  const percent = s.percents[s.deal];
  const split = s.deal === 'split';
  const controls = [button('minus', '−', 'big', 'aria-label="Decrease percentage"'),
    button('edit-percent', `<small>${split ? 'Tip' : 'Percent'}</small><span class="fit">${percent}%</span>`, 'accent'),
    button('plus', '+', 'big', 'aria-label="Increase percentage"')];
  if (split) controls.push(button('edit-people', `<small>People</small>${s.people}`, 'accent'));
  const approximate = !error && split && Number(price(result)) !== Number(format(result));
  return layout('Deals & bills', cycle(name) +
    readout(`${price(s.amount)}  ·  ${caption}`, error ? '' : (approximate ? '≈ ' : '') + price(result),
      error ? '' : `${detailLabel}  ${price(detail)}`, error) +
    grid(controls.length, controls) + applyRow(error) + foot('Select the percentage to enter an exact value'));
}

function currencyPicker(s, title) {
  const selected = s.pair[s.page];
  const codes = list => grid(5, list.map(code =>
    button('pick-' + code, code, selected === code ? 'chosen' : '')), 'dense grow');
  const name = '<p class="foot fit" id="currency-name">Select a currency</p>';
  if (!s.region) {
    return layout(title, codes(quickCodes(s.prefs)) + foot('Browse by region') +
      grid(2, regions.map(r => button('region-' + r.id, r.title, 'accent')), 'dense grow regions') + name);
  }
  const {ranges} = s.region;
  const filters = ranges.length === 1 ? '' : grid(2, ranges.map((list,i) =>
    button('range-' + i, list[0] + ' – ' + list.at(-1), i === s.rangeIndex ? 'chosen' : '')));
  return layout(s.region.title, filters + codes(ranges[s.rangeIndex]) + name);
}

function picker(s) {
  if (s.page === 'categories') {
    return layout('Unit types', grid(3, groups.map(g => button('category-' + g.id, g.title,
      s.prefs.unit === g.id ? 'chosen' : '')), 'dense grow'));
  }
  if (s.page === 'offers') {
    return layout('Deals & bills', grid(2, deals.map(([id,label]) => button('deal-' + id, label,
      s.deal === id ? 'chosen' : '')), 'grow'));
  }
  const title = s.page === 'from' ? 'Convert from' : 'Convert to';
  if (s.pair.id === 'fx') return currencyPicker(s, title);
  const {units} = group(s.pair.id);
  return layout(title, grid(2, units.map(u =>
    button('pick-' + u.id, u.symbol + `<small>${u.label}</small>`,
      s.pair[s.page] === u.id ? 'chosen' : '')), 'grow dense'));
}

function more(s) {
  const priv = s.prefs.private;
  const sound = s.prefs.sound;
  return layout('More',
    grid(2, [button('deals','Deals & bills','accent'),button('pins','★ Favourites','accent')]) +
    `<div class="note-box">Memory <span class="fit" id="memory">${s.memory === null ? 'Empty' : format(s.memory)}</span></div>` +
    grid(4, [['save','MS'],['recall','MR'],['add','M+'],['clear','MC']].map(([id,name]) =>
      button('mem-' + id,name,'',s.memory === null && ['clear','recall'].includes(id) ? 'disabled' : ''))) +
    foot(s.notice || 'Store · Recall · Add · Clear') +
    `<div class="grow"></div>` +
    grid(2, [
      button('private', 'Private mode · ' + (priv ? 'On' : 'Off'), priv ? 'accent' : '', `aria-pressed="${priv}"`),
      button('sound', 'Sound · ' + (sound ? 'On' : 'Off'), sound ? 'accent' : '', `aria-pressed="${sound}"`),
    ]) +
    `<p class="note-box">${priv ? 'Clears the sum and memory when hidden. Pins stay.' : 'Your sum is saved on this device. Enable private mode to clear it when hidden.'}</p>`);
}

function favorites(s) {
  const pins = s.prefs.pins;
  const cards = pins.map((p,i) => {
    const a = unit(p.id,p.from).symbol, b = unit(p.id,p.to).symbol;
    let value;
    try {
      const n = valueOf(s.amount,p);
      value = (p.id === 'fx' ? '≈ ' + currencyAmount(n,p.to) : reading(n,p.id)) + ' ' + b;
    } catch (e) { value = e.message; }
    return button('favorite-' + i, `<small>${a} → ${b}</small><strong class="fit">${value}</strong>`, 'favorite');
  });
  return layout('Favourites', `<p class="fit">Using ${format(s.amount)}</p>` +
    (cards.length ? grid(1, cards) : '<p class="note-box">Use ☆ Pin in Units or Currency to add a pair here.</p>') +
    foot(pins.some(p => p.id === 'fx') ? rateInfo(s) : 'Pin up to four pairs'));
}

function math(s) {
  return layout('Scientific',
    `<div class="math grow stack">${readout('Current value', format(s.amount),s.notice || 'Angles in degrees')}</div>` +
    grid(3,science.map(item => button('math-' + item.id, item.label, 'big', `aria-label="${item.title}"`))) +
    grid(2,[button('pi','π','accent'),button('e','e','accent')]));
}
function editor(s) {
  const title = {amount:'Amount',people:'People',percent:'Percentage'}[s.field];
  const keys = ['7','8','9','del','4','5','6','C','1','2','3','±','0','.'];
  return layout(title,readout(s.fresh ? 'Type to replace' : 'New value', s.typed,
    s.notice || 'Select Done to apply') +
    grid(4, [...keys.map(k => button('num-' + k,k === 'del' ? '⌫' : k,'big',
      (k === '±' && s.field !== 'amount') || (k === '.' && s.field === 'people') ? 'disabled' : '')),
    button('accept','Done','primary','style="grid-column:span 2"')], 'entry'));
}
export function screen(s) {
  switch (s.page) {
    case 'fx': case 'units': return converter(s);
    case 'deals': return shopping(s);
    case 'more': return more(s);
    case 'pins': return favorites(s);
    case 'science': return math(s);
    case 'editor': return editor(s);
    default: return picker(s);
  }
}
