// Make a single local HTML file with exactly the same application modules.
// The glasses use calculator/index.html and the service worker instead.
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
const dir = new URL('./calculator/', import.meta.url);
const read = file => readFile(new URL(file, dir), 'utf8');
const imports = {};
for (const name of await readdir(dir)) {
  if (!name.endsWith('.js') || name === 'sw.js') continue;
  const source = (await read(name)).replaceAll("from './", "from 'calcplus/");
  imports['calcplus/' + name] = 'data:text/javascript;base64,' + Buffer.from(source).toString('base64');
}
const icon = await readFile(new URL('favicon.png',dir),'base64');
const css = await read('style.css');
const html = (await read('index.html'))
  .replace('href="favicon.png"', 'href="data:image/png;base64,' + icon + '"')
  .replace('<link rel="stylesheet" href="style.css">', () => '<style>' + css + '</style>')
  .replace('<script type="module" src="app.js"></script>', () =>
    '<script type="importmap">' + JSON.stringify({imports}) + '</script>\n' +
    '<script type="module">import "calcplus/app.js";</script>');
await mkdir(new URL('./dist/', import.meta.url), {recursive:true});
await writeFile(new URL('./dist/Calc+.html', import.meta.url), html);
console.log('Open dist/Calc+.html in Chrome or Edge.');
