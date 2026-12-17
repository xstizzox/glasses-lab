// Run "node preview-flex.mjs" to create a self-contained, file:// preview.
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';

const source = new URL('./flex/', import.meta.url);
const output = new URL('./dist/', import.meta.url);
const read = (file, encoding = 'utf8') => readFile(new URL(file, source), encoding);
const imports = {};
for (const name of await readdir(source)) {
  if (!name.endsWith('.js') || name === 'sw.js') continue;
  // A data: module has no directory against which to resolve sibling imports.
  const code = (await read(name)).replace(/(\bfrom\s*|\bimport\s*(?:\(\s*)?)(['"])\.\//g, '$1$2flex/');
  imports['flex/' + name] = 'data:text/javascript;base64,' + Buffer.from(code).toString('base64');
}

let html = await read('index.html');
function embed(tag, replacement) {
  if (!html.includes(tag)) throw new Error('Missing Flex preview tag: ' + tag);
  html = html.replace(tag, () => replacement);
}
embed('<link rel="icon" href="icon.png">',
  '<link rel="icon" href="data:image/png;base64,' + await read('icon.png','base64') + '">');
const css = await read('style.css');
const arrow = 'data:image/webp;base64,' + await read('arrow.webp','base64');
const embeddedCSS = css.replace(/url\(\s*(['"]?)arrow\.webp\1\s*\)/g, () => "url('" + arrow + "')");
if (embeddedCSS === css) throw new Error('Missing arrow.webp reference in Flex styles');
embed('<link rel="stylesheet" href="style.css">', '<style>' + embeddedCSS + '</style>');
embed('<script type="module" src="app.js"></script>',
  '<script type="importmap">' + JSON.stringify({imports}) + '</script>\n' +
  '<script type="module">import "flex/app.js";</script>');

await mkdir(output, {recursive:true});
await writeFile(new URL('Flex.html', output), html);
console.log('Open dist/Flex.html in Chrome or Edge.');
