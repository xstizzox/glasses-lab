// node tests/check-flex-cache.mjs
// Run in a fresh Chrome profile on loopback. Never contact the deployed site.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname } from 'node:path';
import puppeteer from 'puppeteer-core';

const root = new URL('../flex/', import.meta.url);
const scope = '/glasses-lab/flex/';
const modules = ['app.js', 'motion.js', 'routine.js', 'art.js', 'tracker.js', 'coach.js'];
const assets = ['', 'index.html', 'style.css', ...modules, 'arrow.webp', 'icon.png',
  '.well-known/icon.png', '.well-known/meta-wearables-manifest.json'];
const types = {'.html':'text/html', '.css':'text/css', '.js':'text/javascript',
  '.json':'application/json', '.png':'image/png', '.webp':'image/webp'};
const files = new Map();
for (const name of [...assets, 'sw.js']) {
  const file = name || 'index.html';
  files.set(scope + name, {type:types[extname(file)], body:await readFile(new URL(file, root))});
}

let network = 'online';
const server = createServer((req, res) => {
  if (network === 'offline') return req.socket.destroy();
  if (network === 'stalled') return;
  const path = new URL(req.url, 'http://localhost').pathname;
  if (path === '/') {
    res.writeHead(200, {'Content-Type':'text/html'});
    return res.end('<!doctype html><link rel="icon" href="data:,"><title>Other app</title>');
  }
  const file = files.get(path);
  if (!file) return res.writeHead(404).end();
  res.writeHead(200, {'Content-Type':file.type, 'Cache-Control':'no-store', 'X-Build':network});
  res.end(file.body);
});
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const origin = 'http://127.0.0.1:' + server.address().port;
const url = origin + scope;
let browser;
try {
  browser = await puppeteer.launch({
    executablePath:process.env.CHROME_PATH || (process.platform === 'win32'
      ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : '/usr/bin/google-chrome'),
  });
  const page = await browser.newPage();
  await page.setViewport({width:600, height:600});
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const visible = () => page.waitForFunction(() => [...document.querySelectorAll('button:enabled')]
    .some(el => el.offsetWidth && el.offsetHeight && getComputedStyle(el).visibility === 'visible'),
    {timeout:3000});

  await page.goto(origin);
  await page.evaluate(async () => {
    localStorage.setItem('calculator:state', 'preserve');
    await caches.open('calculator-v6');
    await caches.open('flex-other');
    await caches.open('flex-v3');
  });
  await page.goto(url);
  await visible();
  await page.waitForFunction(() => !!navigator.serviceWorker.controller, {timeout:5000});
  const installed = await page.evaluate(async () => {
    const registration = await navigator.serviceWorker.ready;
    const names = await caches.keys();
    const active = names.find(name => /^flex-v\d+$/.test(name));
    const entries = active ? await (await caches.open(active)).keys() : [];
    return {scope:registration.scope, names, files:entries.map(r => r.url)};
  });
  assert.equal(installed.scope, url);
  assert.ok(!installed.names.includes('flex-v3'));
  assert.ok(installed.names.includes('calculator-v6') && installed.names.includes('flex-other'));
  assert.deepEqual(installed.files.sort(), assets.map(name => url + name).sort());
  console.log('PASS Flex caches only its own files and retains neighbouring caches.');

  network = 'updated';
  const fresh = await page.reload();
  assert.equal(fresh.headers()['x-build'], 'updated');
  await visible();
  console.log('PASS Online reload prefers the latest build.');

  network = 'stalled';
  const start = Date.now();
  await page.reload({timeout:4500});
  await visible();
  assert.ok(Date.now() - start < 4000, 'The offline copy should handle a stalled connection promptly');
  console.log('PASS Stalled network fallback in ' + (Date.now() - start) + ' ms.');

  network = 'offline';
  await page.setOfflineMode(true);
  const served = new Set();
  page.on('response', r => { if (r.fromServiceWorker()) served.add(r.url()); });
  const offline = await page.goto(url + '?offline=1', {timeout:4500});
  assert.ok(offline.fromServiceWorker());
  assert.equal(offline.headers()['x-build'], 'updated');
  await visible();
  await page.evaluate(async names => {
    for (const name of names) await import(new URL(name, document.baseURI).href);
    // A distinct request keeps a previously decoded CSS image from
    // satisfying this check through Chrome's in-memory image cache.
    const arrow = new Image();
    arrow.src = 'arrow.webp?offline=1';
    await arrow.decode();
  }, modules);
  for (const name of modules) assert.ok(served.has(url + name), 'Missing offline module ' + name);
  assert.ok(served.has(url + 'arrow.webp?offline=1'), 'Missing offline arrow sprite');
  assert.equal(await page.evaluate(() => localStorage.getItem('calculator:state')), 'preserve');
  assert.deepEqual(errors, []);
  console.log('PASS Offline launch loads all modules, decodes the arrow, shows buttons and keeps other app data.');
} finally {
  await browser?.close();
  server.close();
  server.closeAllConnections();
}
