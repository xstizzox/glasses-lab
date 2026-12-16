import { createState, press, write, view, save, restore, evaluate, format } from './calc.js';
import { bindNavigation } from './nav.js';
import { playSound, stopSound } from './sound.js';
import { groups } from './units.js';
import { refreshRates } from './rates.js';
import { currencyName, regions } from './currencies.js';
import { scientific, science } from './tools.js';
import { deals, outcome, pairKey, pairName, screen, settings } from './screens.js';
import { parseConversion } from './query.js';

const byId = id => document.getElementById(id);
const home = byId('home'), sheet = byId('sheet'), pencil = byId('pencil');
const keys = byId('keys');
const focusDestination = bindNavigation(keys, sheet, () => feedback('tick'));
const STORE = 'calculator:state';
const PREFS = 'calculator:preferences';
function saved(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}
function persist(key, value) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch { /* Storage is optional. The session remains usable. */ }
}

let preferences;
try { preferences = JSON.parse(saved(PREFS)); } catch { /* Malformed preferences. */ }
const prefs = settings(preferences);
const s = {
  prefs, page:'home', refresh:'Saved', memory:null, amount:0, notice:'',
  deal:'discount', percents:Object.fromEntries(deals.map(([id,,,rate]) => [id,rate])), people:2,
};
let state = prefs.private ? createState() : restore(saved(STORE));
let pause = null, message = '';
const savePrefs = () => persist(PREFS, JSON.stringify(prefs));

async function feedback(cue) {
  if (!prefs.sound) return;
  const played = await playSound(cue);
  if (played !== false) return;
  prefs.sound = false;
  savePrefs();
  if (s.page === 'more') {
    s.notice = 'Sound unavailable on this device';
    render(activeId());
  }
}

function fit(el) {
  el.style.fontSize = '';
  if (el.scrollWidth <= el.clientWidth) return;
  const scale = (el.clientWidth - 2) / el.scrollWidth;
  el.style.fontSize = parseFloat(getComputedStyle(el).fontSize) * scale + 'px';
}
function display() {
  const shown = view(state);
  const label = byId('label'), line = byId('line'), answer = byId('answer');
  byId('flags').textContent = (prefs.private ? '  Private' : '') + (s.memory !== null ? '  M' : '');
  label.textContent = message || shown.label;
  label.classList.toggle('note', !!message || state.note === 'unreadable');
  line.textContent = state.done && !state.note && String(Number(state.expr)) === state.expr ? '' : shown.line;
  answer.textContent = shown.answer;
  answer.classList.toggle('error', !Number.isFinite(Number(shown.answer)));
  fit(answer);
  fit(label);
}
function update(next, caption = '') {
  state = next;
  message = caption;
  persist(STORE, prefs.private ? null : save(state));
  if (!home.hidden) display();
}
function amountState(value) {
  return {...createState(), expr:String(value), done:true};
}
function activeId() {
  const el = document.activeElement;
  return el.dataset.action || el.dataset.key || el.id;
}
function render(focus) {
  home.hidden = s.page !== 'home';
  sheet.hidden = !home.hidden;
  if (!home.hidden) {
    sheet.replaceChildren();
    display();
    const key = [...home.querySelectorAll('button,input')].find(el => (el.dataset.key || el.id) === focus);
    focusDestination(key || home.querySelector('[data-key="5"]'));
  } else {
    sheet.innerHTML = screen(s);
    sheet.querySelectorAll('.fit').forEach(fit);
    const buttons = [...sheet.querySelectorAll('button:enabled')];
    focusDestination(buttons.find(b => b.dataset.action === focus) || buttons[1] || buttons[0]);
  }
}
window.addEventListener('resize', () => {
  if (home.hidden) sheet.querySelectorAll('.fit').forEach(fit);
  else display();
});
// Keep the currency grid compact. Show the selected code's name in one line.
sheet.addEventListener('focusin', e => {
  const label = byId('currency-name');
  if (!label) return;
  const [type, value] = e.target.dataset.action.split('-');
  const region = regions.find(r => r.id === value);
  if (type === 'pick') label.textContent = currencyName(value);
  else if (region) label.textContent = region.title + ' · ' + region.ranges.flat().length + ' currencies';
  else if (type === 'range') label.textContent = 'Select a range of currency codes';
  else label.textContent = s.region ? 'Back to regions' : 'Back to Currency';
  fit(label);
});

// Keep only the navigation depth in browser history. The largest stack is
// keypad → More → favourites → conversion → picker (five entries).
const path = [];
let returning = false;
if (history.state?.depth) history.replaceState({depth:0}, '');
function openPage(page, focus) {
  path.push({ page:s.page, focus:activeId(), amount:s.amount });
  history.pushState({depth:path.length}, '');
  s.page = page;
  s.notice = '';
  render(focus);
  if (page === 'fx' || (page === 'pins' && prefs.pins.some(p => p.id === 'fx'))) requestRates();
}
function back(all = false) {
  if (returning || !path.length) return;
  // Regions filter the same picker so they never need a sixth history entry.
  if (!all && s.region) {
    const focus = 'region-' + s.region.id;
    s.region = null;
    return render(focus);
  }
  returning = true;
  history.go(all ? -path.length : -1);
}
window.addEventListener('popstate', e => {
  returning = false;
  const depth = e.state?.depth ?? 0;
  if (depth >= path.length) {
    history.replaceState({depth:path.length}, '');
    return;
  }
  const parent = path[depth];
  path.length = depth;
  s.region = null;
  s.page = parent.page;
  if (s.page === 'more' || s.page === 'pins') s.amount = parent.amount;
  s.notice = '';
  render(parent.focus);
});
function use(value, caption) {
  if (!Number.isFinite(value)) throw new RangeError('Too large');
  update(amountState(value), caption);
  back(true);
}

let requested = 0;
async function requestRates(force = false) {
  if (s.refresh === 'Updating' || (!force && Date.now() - requested < 300000)) return;
  requested = Date.now();
  s.refresh = 'Updating';
  render(activeId());
  try {
    await refreshRates();
    s.refresh = 'Updated';
  } catch {
    s.refresh = 'Saved';
  }
  if (s.page === 'fx' || s.page === 'pins') {
    if (s.refresh === 'Saved') s.notice = 'Refresh failed · Using saved rates';
    else s.notice = '';
    render(activeId());
  }
}

// The calculator and shortcut row share one four-column surface.
function pressKey(key) {
  const next = press(state, key);
  feedback(key === '=' && next.done ? 'result' : 'click');
  update(next);
}
keys.addEventListener('keydown', e => {
  if (e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.target === pencil) {
    if (e.key === 'Enter' && pencil.value) { e.preventDefault(); readPencil(); }
  } else if (/^[0-9.,+*/%=-]$/.test(e.key) || ['Backspace','Delete'].includes(e.key)) {
    e.preventDefault();
    pressKey(({Backspace:'back', Delete:'clear', ',':'.'})[e.key] || e.key);
  }
});
keys.addEventListener('click', e => {
  if (e.target === pencil) return feedback('click');
  const key = e.target.closest('button');
  if (!key) return;
  if (key.dataset.key) return pressKey(key.dataset.key);
  feedback('click');
  const result = evaluate(state.expr || '0');
  if (!result.ok || state.note === 'unreadable') {
    message = 'Finish the calculation first';
    display();
    return;
  }
  s.amount = result.value;
  openPage(key.id, {units:'cycle', fx:'from', science:'math-sqrt', more:'deals'}[key.id]);
});
function readPencil() {
  clearTimeout(pause);
  const text = pencil.value;
  pencil.value = '';
  pencil.classList.remove('typing');
  if (!text.trim()) return;
  const query = parseConversion(text);
  if (!query) { update(write(state, text)); return; }
  const { amount, id, from, to } = query;
  s.amount = amount;
  prefs.pairs[id] = {id, from, to};
  if (id !== 'fx') prefs.unit = id;
  savePrefs();
  update(amountState(amount), 'From your writing');
  openPage(id === 'fx' ? 'fx' : 'units', 'use');
}
pencil.addEventListener('change', readPencil);
pencil.addEventListener('input', () => {
  clearTimeout(pause);
  pencil.classList.toggle('typing', !!pencil.value);
  // The system composer can deliver a complete expression without 'change'.
  // Allow a longer pause when typing a conversion on a keyboard.
  pause = setTimeout(readPencil, /\b(to|in)\b/i.test(pencil.value) ? 2500 : 1000);
});

function setCategory(id) {
  if (s.page === 'offers' || s.page === 'deals') s.deal = id;
  else { prefs.unit = id; savePrefs(); }
}
function cycle(delta) {
  const shop = s.page === 'deals';
  const list = shop ? deals.map(([id]) => id) : groups.map(g => g.id);
  const i = list.indexOf(shop ? s.deal : prefs.unit);
  setCategory(list[(i + delta + list.length) % list.length]);
  s.notice = '';
  render(delta < 0 ? 'previous' : 'next');
}
function pin(pair) {
  const index = prefs.pins.findIndex(p => pairKey(p) === pairKey(pair));
  if (index >= 0) prefs.pins.splice(index, 1);
  else if (prefs.pins.length === 4) s.notice = 'Four pins saved · Open a favourite to unpin';
  else prefs.pins.push({...pair});
  savePrefs();
}
function editor(field) {
  s.field = field;
  const value = field === 'percent' ? s.percents[s.deal] : s[field];
  s.typed = format(value);
  s.fresh = true;
  openPage('editor', 'num-5');
}
function edit(key) {
  if (key === 'C') s.typed = '0';
  else if (key === 'del') s.typed = s.typed.includes('e') ? '0' : s.typed.slice(0,-1).replace(/^-$|^$/, '0');
  else if (key === '±') s.typed = s.typed.startsWith('-') ? s.typed.slice(1) : '-' + s.typed;
  else {
    if (s.fresh || s.typed.includes('e')) s.typed = '0';
    if (key === '.' && s.typed.includes('.')) return;
    if (s.typed.replace(/[-.]/g,'').length >= 12) { s.notice = 'Up to 12 digits'; return; }
    if (key !== '.') s.typed = s.typed.replace(/^(-?)0$/, '$1');
    s.typed += key;
  }
  s.fresh = false;
}
function acceptEdit() {
  const n = Number(s.typed);
  if (!Number.isFinite(n)) throw new RangeError('Check number');
  if (s.field === 'people' && (!Number.isInteger(n) || n < 1 || n > 999)) throw new RangeError('Use 1–999 people');
  if (s.field === 'percent') s.percents[s.deal] = n;
  else s[s.field] = n;
  back();
}
function action(id) {
  const p = prefs.pairs[s.page === 'fx' ? 'fx' : prefs.unit];
  switch (id) {
    case 'back': return back();
    case 'use': return use(outcome(s).result, s.page === 'deals' ? deals.find(([key]) => key === s.deal)[1] : pairName(p));
    case 'refresh': return requestRates(true);
    case 'previous': return cycle(-1);
    case 'next': return cycle(1);
    case 'cycle': return s.page === 'units' ? openPage('categories','category-' + prefs.unit) : openPage('offers','deal-' + s.deal);
    case 'from': case 'to':
      s.pair = p;
      return openPage(id, 'pick-' + p[id]);
    case 'swap':
      [p.from,p.to] = [p.to,p.from];
      savePrefs();
      break;
    case 'pin': pin(p); break;
    case 'plus': case 'minus':
      s.percents[s.deal] = Math.max(0,Number(format(s.percents[s.deal] + (id === 'plus' ? 1 : -1))));
      break;
    case 'deals': return openPage(id,'cycle');
    case 'pins': return openPage(id);
    case 'sound':
      prefs.sound = !prefs.sound;
      savePrefs();
      if (prefs.sound) feedback('click');
      else stopSound();
      break;
    case 'private':
      if (prefs.private) clearSession();
      prefs.private = !prefs.private;
      savePrefs();
      persist(STORE, null);
      break;
    case 'mem-clear': s.memory = null; break;
    case 'mem-recall': return use(s.memory,'Memory');
    case 'mem-save': s.memory = s.amount; break;
    case 'mem-add': {
      const total = (s.memory ?? 0) + s.amount;
      if (!Number.isFinite(total)) throw new RangeError('Too large');
      s.memory = total;
      break;
    }
    case 'pi': return use(Math.PI,'π');
    case 'e': return use(Math.E,'Euler’s number');
    case 'accept': return acceptEdit();
    default: {
      const [type, ...parts] = id.split('-');
      const value = parts.join('-');
      switch (type) {
        case 'num': edit(value); break;
        case 'edit': return editor(value);
        case 'math': return use(scientific(value,s.amount), science.find(i => i.id === value).title);
        case 'category': case 'deal': setCategory(value); return back();
        case 'region': case 'range': {
          const current = s.pair[s.page];
          if (type === 'region') {
            s.region = regions.find(r => r.id === value);
            s.rangeIndex = Math.max(0, s.region.ranges.findIndex(list => list.includes(current)));
          } else s.rangeIndex = Number(value);
          const codes = s.region.ranges[s.rangeIndex];
          return render('pick-' + (codes.includes(current) ? current : codes[0]));
        }
        case 'pick': {
          s.region = null;
          const other = s.page === 'from' ? 'to' : 'from';
          if (s.pair[other] === value) s.pair[other] = s.pair[s.page];
          s.pair[s.page] = value;
          savePrefs();
          return back();
        }
        case 'favorite': {
          const pair = prefs.pins[Number(value)];
          prefs.pairs[pair.id] = {...pair};
          if (pair.id !== 'fx') prefs.unit = pair.id;
          savePrefs();
          return openPage(pair.id === 'fx' ? 'fx' : 'units','edit-amount');
        }
      }
    }
  }
  render(id);
}
sheet.addEventListener('click', e => {
  const id = e.target.closest('button')?.dataset.action;
  if (!id || returning) return;
  s.notice = '';
  if (id !== 'sound') feedback('click');
  try { action(id); } catch (error) {
    if (!(error instanceof RangeError)) throw error;
    s.notice = error.message;
    render(id);
  }
});
sheet.addEventListener('keydown', e => {
  if (e.key === 'Escape') { e.preventDefault(); back(); }
});

function clearSession() {
  clearTimeout(pause);
  pencil.value = '';
  pencil.classList.remove('typing');
  s.memory = null;
  s.amount = 0;
  s.typed = '0';
  for (const step of path) step.amount = 0;
  s.people = 2;
  s.percents = Object.fromEntries(deals.map(([id,,,rate]) => [id,rate]));
  update(createState());
}
function forgetPrivate() {
  if (!prefs.private) return;
  clearSession();
  sheet.replaceChildren();
  display();
  if (path.length) back(true);
}
function hideApp() {
  stopSound();
  forgetPrivate();
}
document.addEventListener('visibilitychange', () => { if (document.hidden) hideApp(); });
window.addEventListener('pagehide', hideApp);
render('5');

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
