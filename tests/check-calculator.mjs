// Opens the calculator the way the glasses do: a 600 x 600 window where arrow
// keys move the highlight and Enter selects. Prints PASS/FAIL lines.
//
//   node tests/check-calculator.mjs [screenshot-folder]

import { checkTools } from './check-tools.mjs';
import { checkSwipes } from './check-swipes.mjs';
import { checkSound } from './check-sound.mjs';
import puppeteer from 'puppeteer-core';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const shots = process.argv[2] || null;
if (shots) fs.mkdirSync(shots, { recursive: true });

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
};
// Served under /glasses-lab/ so that addresses look as they do on GitHub Pages.
const MOUNT = '/glasses-lab';
const requests = []; // every path asked for, in order
let hanging = false; // true: answers arrive only after 8 seconds
const server = http
  .createServer((req, res) => {
    let urlPath = decodeURIComponent(req.url.split('?')[0]);
    requests.push(urlPath.replace(MOUNT, ''));
    const answer = () => {
      if (res.destroyed) return;
      if (urlPath.endsWith('/__blank')) {
        // An empty page on the same address, for preparing the browser before the first visit.
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end('<!doctype html><link rel="icon" href="data:,"><title>blank</title>');
        return;
      }
      if (!urlPath.startsWith(`${MOUNT}/`)) { res.writeHead(404); res.end('not found'); return; }
      let inside = urlPath.slice(MOUNT.length);
      if (inside.endsWith('/')) inside += 'index.html';
      const file = path.join(root, inside);
      if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
        res.writeHead(404);
        res.end('not found');
        return;
      }
      res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
      fs.createReadStream(file).pipe(res);
    };
    if (hanging) setTimeout(answer, 8000).unref();
    else answer();
  })
  .listen(0);
const base = `http://127.0.0.1:${server.address().port}${MOUNT}/calculator/`;

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH || (process.platform === 'win32' ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : '/usr/bin/google-chrome'),
  args: ['--no-sandbox', ...(process.env.PLAIN_CHROME ? [] : ['--enable-spatial-navigation'])],
});
const page = await browser.newPage();
await page.setViewport({ width: 600, height: 600 });

const problems = [];
page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
page.on('console', (m) => { if (m.type() === 'error') problems.push(`console: ${m.text()}`); });
page.on('requestfailed', (r) => problems.push(`request failed: ${r.url()}`));
page.on('response', (r) => { if (r.status() >= 400) problems.push(`${r.status()} ${r.url()}`); });

const results = [];
const check = (name, ok, detail = '') => results.push(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? `  [${detail}]` : ''}`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const text = (id) => page.evaluate((i) => document.getElementById(i)?.textContent ?? '(missing)', id);
const active = () => page.evaluate(() => document.activeElement?.dataset?.key ?? document.activeElement?.id ?? '');
const shot = async (name) => { if (shots) await page.screenshot({ path: path.join(shots, `${name}.png`) }); };

const GRID = [
  ['clear', 'back', '%', '/'],
  ['7', '8', '9', '*'],
  ['4', '5', '6', '-'],
  ['1', '2', '3', '+'],
  ['pencil', '0', '.', '='],
];
const where = (name) => {
  for (let r = 0; r < GRID.length; r += 1) {
    const c = GRID[r].indexOf(name);
    if (c !== -1) return [r, c];
  }
  throw new Error(`no such key: ${name}`);
};

// Move the highlight with arrow keys only, the way a thumb swipe does.
async function goTo(target) {
  const current = await active();
  if (!GRID.flat().includes(current)) return false; // the page is not showing the keypad
  const [fromRow, fromCol] = where(current);
  const [toRow, toCol] = where(target);
  for (let i = 0; i < Math.abs(toRow - fromRow); i += 1) await page.keyboard.press(toRow > fromRow ? 'ArrowDown' : 'ArrowUp');
  for (let i = 0; i < Math.abs(toCol - fromCol); i += 1) await page.keyboard.press(toCol > fromCol ? 'ArrowRight' : 'ArrowLeft');
  return (await active()) === target;
}
async function tap(key) {
  const arrived = await goTo(key);
  await page.keyboard.press('Enter');
  return arrived;
}
async function writeText(value, event) {
  await goTo('pencil');
  await page.keyboard.type(value);
  if (event === 'change') await page.evaluate(() => document.getElementById('pencil').dispatchEvent(new Event('change', { bubbles: true })));
}

// Before the first visit: an old cache of this app and a cache of some other app on the same address.
await page.goto(`${base}__blank`);
await page.evaluate(async () => { await caches.open('calculator-v5'); await caches.open('pet-v1'); });

const response = await page.goto(base, { waitUntil: 'load' });
check('page loads', response.status() === 200, String(response.status()));

if (response.status() === 200) {
  // 1. Layout
  const layout = await page.evaluate(() => ({
    w: document.scrollingElement.scrollWidth,
    h: document.scrollingElement.scrollHeight,
    boxes: [...document.querySelectorAll('#label, #line, #answer, #pad button, #pencil')].map((e) => {
      const r = e.getBoundingClientRect();
      return [e.dataset.key || e.id, Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)];
    }),
  }));
  check('1 nothing overflows at 600 x 600', layout.w <= 600 && layout.h <= 600, `${layout.w}x${layout.h}`);
  const outside = layout.boxes.filter(([, l, t, r, b]) => l < 0 || t < 0 || r > 600 || b > 600);
  check('1 every control is inside the display', layout.boxes.length === 23 && outside.length === 0, `${layout.boxes.length} boxes, outside: ${JSON.stringify(outside)}`);
  const sizes = layout.boxes.filter(([name]) => !['label', 'line', 'answer'].includes(name)).map(([, l, t, r, b]) => [r - l, b - t]);
  check('1 keys are large enough to read', sizes.every(([w, h]) => w >= 100 && h >= 55), JSON.stringify(sizes[0]));

  // 2. Start
  check('2 highlight starts on 5', (await active()) === '5', await active());
  check('2 hint and zero on first open', (await text('label')) === 'Swipe to move, pinch to press' && (await text('answer')) === '0', `${await text('label')} / ${await text('answer')}`);
  await shot('1-start');

  // 3. Every control can be reached with arrows alone, there and back
  const unreachable = [];
  for (const name of GRID.flat()) {
    if (!(await goTo(name))) unreachable.push(`${name} (landed on ${await active()})`);
    if (!(await goTo('5'))) unreachable.push(`back from ${name} (landed on ${await active()})`);
  }
  check('3 all 20 controls reachable by arrow keys', unreachable.length === 0, unreachable.join(', '));

  // 4. A sum by arrows and Enter
  const arrivals = [];
  for (const key of ['2', '4', '0', '*', '1', '8', '%']) arrivals.push(await tap(key));
  check('4 keying 240 × 18 %', arrivals.every(Boolean) && (await text('line')) === '240 × 18 %' && (await text('answer')) === '43.2', `${await text('line')} = ${await text('answer')}`);
  check('4 highlight stays on the key just pressed', (await active()) === '%', await active());
  check('4 hint is gone while typing', (await text('label')).trim() === '', await text('label'));
  await shot('2-typing');

  // 5. Equals, then a new sum
  await tap('=');
  await tap('5');
  check('5 a digit after = starts a new sum', (await text('line')) === '5' && (await text('answer')) === '5', `${await text('line')} = ${await text('answer')}`);

  // 6. Pencil, text arriving with a change event
  await writeText('12,5 + 3', 'change');
  check('6 written sum is read', (await text('label')) === 'Read from your writing' && (await text('line')) === '12.5 + 3' && (await text('answer')) === '15.5', `${await text('label')} / ${await text('line')} = ${await text('answer')}`);
  const pencilAfter = await page.evaluate(() => ({ value: document.getElementById('pencil').value, focused: document.activeElement.id }));
  check('6 pencil field is empty again and still highlighted', pencilAfter.value === '' && pencilAfter.focused === 'pencil', JSON.stringify(pencilAfter));
  await shot('3-written');

  // 7. Pencil, text arriving with input events only
  await writeText('two plus two', 'input-only');
  let answer = '';
  for (let i = 0; i < 15 && answer !== '4'; i += 1) { await sleep(100); answer = await text('answer'); }
  check('7 spoken sum is read without a change event', answer === '4' && (await text('line')) === '2 + 2', `${await text('line')} = ${answer}`);
  await sleep(1200);
  check('7 it is read only once', (await text('answer')) === '4' && (await text('label')) === 'Read from your writing', `${await text('label')} / ${await text('answer')}`);

  // 8. Unreadable text
  await writeText('hello', 'change');
  check('8 unreadable text is shown, nothing calculated', (await text('label')) === "Couldn't read that" && (await text('line')) === 'hello' && (await text('answer')) === '—', `${await text('label')} / ${await text('line')} / ${await text('answer')}`);
  await shot('4-unreadable');
  await tap('7');
  check('8 the next key starts fresh', (await text('line')) === '7' && (await text('label')).trim() === '', `${await text('line')} / ${await text('label')}`);

  // 9. Remembering
  await tap('clear');
  await tap('7');
  await tap('8');
  await page.reload({ waitUntil: 'load' });
  const stored = await page.evaluate(() => localStorage.getItem('calculator:state'));
  check('9 the sum is still there after reopening', (await text('line')) === '78' && stored !== null, `${await text('line')} / ${stored}`);
  check('9 highlight starts on 5 again', (await active()) === '5', await active());

  // 10. Damaged storage
  await page.evaluate(() => localStorage.setItem('calculator:state', 'not json'));
  await page.reload({ waitUntil: 'load' });
  check('10 damaged storage gives an empty calculator', (await text('label')) === 'Swipe to move, pinch to press' && (await text('answer')) === '0', `${await text('label')} / ${await text('answer')}`);

  // 11. Long answers and messages stay inside the display
  for (const [name, expr] of [['long answer', '123456789012/7'], ['huge answer', '99999999999*99999999999'], ['message', '5/0']]) {
    await page.evaluate((e) => localStorage.setItem('calculator:state', JSON.stringify({ expr: e, done: false })), expr);
    await page.reload({ waitUntil: 'load' });
    const fit = await page.evaluate(() => {
      // Measure the text itself: the answer box hides anything that sticks out on the left.
      const a = document.getElementById('answer');
      const box = a.getBoundingClientRect();
      const range = document.createRange();
      range.selectNodeContents(a);
      const ink = range.getBoundingClientRect();
      return { text: a.textContent, boxLeft: Math.round(box.left), inkLeft: Math.round(ink.left), inkRight: Math.round(ink.right), inkTop: Math.round(ink.top), boxTop: Math.round(box.top), pageW: document.scrollingElement.scrollWidth };
    });
    check(`11 ${name} fits`, fit.text.length > 0 && fit.inkLeft >= fit.boxLeft && fit.inkRight <= 600 && fit.inkTop >= fit.boxTop - 1 && fit.pageW <= 600, JSON.stringify(fit));
    if (name === 'long answer') await shot('5-long');
  }

  // 12. Name and icon for the glasses
  const manifest = await page.evaluate(async () => {
    const r = await fetch('.well-known/meta-wearables-manifest.json');
    if (!r.ok) return { status: r.status };
    const j = await r.json();
    const beside = await fetch(new URL(j.appearance.icon.src, r.url));
    const besidePage = await fetch(new URL(j.appearance.icon.src, location.href));
    return { status: r.status, type: r.headers.get('content-type'), name: j.name, version: j.version, theme: j.appearance.theme_color, iconBesideManifest: beside.status, iconBesidePage: besidePage.status };
  });
  check('12 manifest and icon', manifest.status === 200 && manifest.name === 'Calc+' && manifest.version === 1 && manifest.iconBesideManifest === 200 && manifest.iconBesidePage === 200 && /json/.test(manifest.type), JSON.stringify(manifest));

  const head = await page.evaluate(() => ({
    capable: document.querySelector('meta[name="mrbd-web-app-capable"]')?.content,
    name: document.querySelector('meta[name="application-name"]')?.content,
    description: document.querySelector('meta[name="description"]')?.content?.length > 0,
    viewport: document.querySelector('meta[name="viewport"]')?.content,
    background: getComputedStyle(document.body).backgroundColor,
  }));
  check('12 head tags and black background', head.capable === 'yes' && head.name === 'Calc+' && head.description && head.viewport === 'width=device-width, initial-scale=1' && head.background === 'rgb(0, 0, 0)', JSON.stringify(head));

  // 14. At an edge, one more swipe wraps to the opposite side
  await page.reload({ waitUntil: 'load' });
  const wraps = [];
  const step = async (key, want) => {
    await page.keyboard.press(key);
    const got = await active();
    if (got !== want) wraps.push(`${key}: wanted ${want}, got ${got}`);
  };
  await goTo('4');
  await step('ArrowLeft', '-');
  await step('ArrowRight', '4');
  await goTo('back');
  await step('ArrowUp', 'fx'); await step('ArrowUp', '0');
  await step('ArrowDown', 'fx'); await step('ArrowDown', 'back');
  await goTo('pencil');
  await step('ArrowLeft', '=');
  await step('ArrowRight', 'pencil');
  await step('ArrowDown', 'units'); await step('ArrowDown', 'clear');
  await step('ArrowUp', 'units'); await step('ArrowUp', 'pencil');
  check('14 edges wrap around', wraps.length === 0, wraps.join('; '));
  const inner = [];
  await goTo('5');
  for (const [key, want] of [['ArrowRight', '6'], ['ArrowLeft', '5'], ['ArrowUp', '8'], ['ArrowDown', '5']]) {
    await page.keyboard.press(key);
    const got = await active();
    if (got !== want) inner.push(`${key}: wanted ${want}, got ${got}`);
  }
  check('14 away from the edges a swipe still moves one key', inner.length === 0, inner.join('; '));
  await tap('4');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('Enter');
  await tap('1');
  check('14 wrapping then selecting presses the right key', (await text('line')).endsWith('4 − 1'), await text('line'));

  // 15. Works without a connection
  const helper = await page.evaluate(async () => {
    if (!('serviceWorker' in navigator)) return { supported: false };
    const registration = await Promise.race([navigator.serviceWorker.ready, new Promise((r) => setTimeout(() => r(null), 5000))]);
    if (!registration) return { supported: true, ready: false, names: await caches.keys() };
    for (let i = 0; i < 50 && !navigator.serviceWorker.controller; i += 1) await new Promise((r) => setTimeout(r, 100));
    const names = await caches.keys();
    const saved = names.includes('calculator-v6')
      ? (await (await caches.open('calculator-v6')).keys()).map((r) => new URL(r.url).pathname.replace(/^.*\/calculator\//, '')).sort()
      : [];
    return { supported: true, ready: true, scope: new URL(registration.scope).pathname, controlled: Boolean(navigator.serviceWorker.controller), names, saved };
  });
  check('15 the offline helper covers the calculator and nothing else', helper.ready === true && helper.scope === `${MOUNT}/calculator/` && helper.controlled === true, JSON.stringify(helper));
  check('15 the app files are saved on the device', ['', 'app.js', 'calc.js', 'favicon.png', 'icon.png', 'index.html', 'nav.js', 'sound.js', 'style.css', 'screens.js', 'tools.js', 'units.js', 'rates.js', 'currencies.js', 'query.js'].every((f) => (helper.saved || []).includes(f)), JSON.stringify(helper.saved));
  check('15 an old calculator cache is cleared, another app\'s cache is left alone', (helper.names || []).includes('calculator-v6') && !(helper.names || []).includes('calculator-v5') && (helper.names || []).includes('pet-v1'), JSON.stringify(helper.names));

  requests.length = 0;
  await page.reload({ waitUntil: 'load' });
  check('15 online, the newest files are still asked for', ['/calculator/', '/calculator/app.js', '/calculator/calc.js', '/calculator/nav.js'].every((u) => requests.includes(u)), requests.join(' '));

  // 13. Nothing went wrong along the way (checked before the connection is cut on purpose)
  check('13 no page errors or failed requests', problems.length === 0, problems.join(' | '));
  await checkTools(page, check, shot);
  await checkSwipes(browser, base, check);
  await checkSound(browser, base, check);
  check('21 no browser errors in calculator tools', problems.length === 0, problems.join(' | '));
  const errorsOffline = [];
  page.on('pageerror', (e) => errorsOffline.push(e.message));

  await tap('clear');
  await tap('7');
  hanging = true;
  let started = Date.now();
  await page.reload({ waitUntil: 'load', timeout: 20000 }).catch(() => {});
  const hangingTook = Date.now() - started;
  hanging = false;
  check('15 on a hanging connection it opens from the saved copy within a few seconds', hangingTook < 6000 && (await text('line')) === '7', `${hangingTook} ms, line ${await text('line')}`);

  await new Promise((done) => { server.close(done); server.closeAllConnections(); });
  started = Date.now();
  await page.reload({ waitUntil: 'load', timeout: 20000 }).catch(() => {});
  const offlineTook = Date.now() - started;
  const reopened = (await text('line')) === '7';
  await tap('+');
  await tap('3');
  check('15 with no connection it opens, remembers the sum and calculates', reopened && (await text('line')) === '7 + 3' && (await text('answer')) === '10' && offlineTook < 3000, `${offlineTook} ms, ${await text('line')} = ${await text('answer')}`);
  await goTo('4');
  await page.keyboard.press('ArrowLeft');
  check('15 with no connection the keypad still wraps', (await active()) === '-', await active());
  await writeText('100 F to C','change');
  await page.waitForSelector('.value', {timeout:3000});
  check('22 direct conversion still works offline', (await page.$eval('.value',el=>el.textContent)) === '≈ 37.78 °C');
  await page.keyboard.press('Escape');
  await page.waitForSelector('#home', {visible:true});
  await page.setOfflineMode(true);
  await page.click('#fx');
  await page.waitForFunction(()=>document.querySelector('.refresh')?.textContent.includes('Saved'), {timeout:8500});
  check('22 offline conversion uses saved dated rates', await page.evaluate(() =>
    /Frankfurter .*\d{4}-\d{2}-\d{2}/.test(document.querySelector('.refresh').textContent) && document.querySelector('.value').textContent.includes('EUR')));
  await page.click('[data-action="to"]');
  await page.click('[data-action="region-middle"]');
  await page.click('[data-action="pick-AED"]');
  await page.waitForSelector('.value', {timeout:3000});
  check('22 offline regional picker converts 100 USD to dirhams', await page.$eval('.value',el=>el.textContent) === '≈ 367.25 AED');
  check('15 no page errors without a connection', errorsOffline.length === 0, errorsOffline.join(' | '));
} else {
  check('13 no page errors or failed requests', problems.length === 0, problems.join(' | '));
}

console.log(results.join('\n'));
await browser.close();
if (server.listening) { server.close(); server.closeAllConnections(); }
process.exit(results.some((r) => r.startsWith('FAIL')) ? 1 : 0);
