# Glasses Calculator Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A calculator web app for Meta Ray-Ban Display glasses with a swipe-and-pinch keypad and a pencil key for written or spoken sums.

**Architecture:** One static page under `calculator/`. All reading and calculating lives in `calc.js`, a pure ES module with no DOM access, tested with Node's built-in test runner. `app.js` wires that module to the page: buttons, the pencil text field, the display and on-device storage.

**Tech Stack:** Plain HTML, CSS and JavaScript (ES modules), no build step, no runtime dependencies. Tests: `node --test`. Browser check: `puppeteer-core` driving `/usr/bin/google-chrome`.

**Spec:** `docs/superpowers/specs/2026-11-29-calculator-design.md`

## Global Constraints

- Served by GitHub Pages from the repository root; the app's address is `/glasses-lab/calculator/`. All paths inside the app are relative.
- 600 × 600 additive display: page background `#000`, lit elements only. Layout comes from the real viewport, capped at 600 px.
- Gestures arrive as arrow steps and Enter. Keys are native `<button>` elements and the pencil is a native `<input type="text">`. No `keydown` listeners on `document` or `window`, no synthesised clicks, no custom focus manager.
- Head tags: viewport `width=device-width, initial-scale=1`, `application-name` and `description`, `<meta name="mrbd-web-app-capable" content="yes">`.
- No network requests from the app. No drag, motion sensors or sound.
- Storage entry name: `calculator:state`. Storage failures are ignored.
- Exact copy: hint `Swipe to move, pinch to press`; `Read from your writing`; `Couldn't read that`; `Can't divide by 0`.
- Decimals are displayed with a point. Answers show at most 12 significant digits.

## Review Focus

Inputs the spec implies but does not spell out, most likely first. Each has a test in the task named.

1. English dictation writes one thousand as `1,000`. A person expects 1000, not 1. The spec's "comma is the decimal mark" rule is refined: a single comma followed by exactly three digits, after one to three digits that are not just `0`, is a thousands separator. (Task 2; the spec is updated in Task 2.)
2. Dictation spells small numbers as words: `two plus two`. A person expects 4. Number words from zero to ninety-nine are read. (Task 2)
3. The same separator twice in one number, `1.000.000`, cannot hold two decimal marks. A person expects one million. (Task 2)
4. A very large answer shown as `1e+21` and then continued with an operator must still calculate, and a long answer must stay inside the display. (Tasks 1 and 4)
5. Stored state that is damaged or from an older version must give an empty calculator, not a blank or broken screen. (Task 3)

---

## File Structure

| File | Responsibility |
|---|---|
| `package.json` | `"type": "module"`, test scripts, `puppeteer-core` as a dev dependency |
| `.gitignore` | `node_modules/` |
| `calculator/calc.js` | Pure logic: `evaluate`, `format`, `normalise`, `pretty`, `createState`, `press`, `write`, `view`, `save`, `restore` |
| `calculator/app.js` | DOM wiring only |
| `calculator/index.html` | Markup and styles |
| `calculator/icon.png`, `calculator/favicon.png`, `calculator/.well-known/icon.png`, `calculator/.well-known/meta-wearables-manifest.json` | App name and icon on the glasses |
| `tests/calc.test.js` | Unit tests for `calc.js` |
| `tests/check-calculator.mjs` | Headless browser check of the page |

---

### Task 1: Working out a sum

**Files:**
- Create: `package.json`, `.gitignore`, `calculator/calc.js`
- Test: `tests/calc.test.js`

**Interfaces:**
- Produces:
  - `evaluate(expr: string): { ok: true, value: number } | { ok: false, error: 'incomplete' | 'divide-by-zero' | 'syntax' | 'too-large' }`. `expr` is canonical: digits, `.`, `+ - * /`, `%`, `( )`, no spaces; numbers may carry an exponent such as `1e+21`.
  - `format(value: number): string`

- [ ] **Step 1: Write the failing tests**

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluate, format } from '../calculator/calc.js';

const val = (e) => { const r = evaluate(e); assert.equal(r.ok, true, e); return r.value; };
const err = (e) => { const r = evaluate(e); assert.equal(r.ok, false, e); return r.error; };
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} vs ${b}`);

test('order of operations', () => {
  assert.equal(val('2+3*4'), 14);
  assert.equal(val('10-2-3'), 5);
  assert.equal(val('(2+3)*4'), 20);
  assert.equal(val('2(3+4)'), 14);
  assert.equal(val('-5+3'), -2);
  assert.equal(val('8/4/2'), 1);
});

test('percent follows pocket-calculator habit', () => {
  near(val('240*18%'), 43.2);
  near(val('240/18%'), 240 / 0.18);
  near(val('240+18%'), 283.2);
  near(val('240-18%'), 196.8);
  near(val('18%'), 0.18);
  near(val('18%*240'), 43.2);
  near(val('100+10%+10%'), 121);
});

test('errors', () => {
  assert.equal(err('5/0'), 'divide-by-zero');
  assert.equal(err('5/(2-2)'), 'divide-by-zero');
  assert.equal(err('2+'), 'incomplete');
  assert.equal(err(''), 'incomplete');
  assert.equal(err('(2+3'), 'incomplete');
  assert.equal(err('2+*3'), 'syntax');
  assert.equal(err('2)'), 'syntax');
  assert.equal(err('9e+307*100'), 'too-large');
});

test('numbers with an exponent are accepted', () => {
  assert.equal(val('1e+21+1'), 1e21 + 1);
  near(val('1e-7*2'), 2e-7);
});

test('format', () => {
  assert.equal(format(43.2), '43.2');
  assert.equal(format(0.1 + 0.2), '0.3');
  assert.equal(format(240 / 0.18), '1333.33333333');
  assert.equal(format(1234567.891), '1234567.891');
  assert.equal(format(-0), '0');
  assert.equal(format(1e21), '1e+21');
  assert.equal(format(-2.5), '-2.5');
});
```

- [ ] **Step 2: Run to see them fail**

Run: `node --test tests/*.test.js`
Expected: FAIL, cannot find `../calculator/calc.js`

- [ ] **Step 3: Implement `evaluate` and `format` in `calculator/calc.js`**

`package.json`: `{ "private": true, "type": "module", "scripts": { "test": "node --test tests/*.test.js", "check": "node tests/check-calculator.mjs" }, "devDependencies": { "puppeteer-core": "^24" } }`.

Recursive descent over the canonical string. The percent rule is the part the signature does not determine:

```
sum     := product (('+' | '-') product)*
product := unary (('*' | '/') unary | implicit '(' ...)*
unary   := '-' unary | primary '%'?
primary := number | '(' sum ')'
```

- A product made of exactly one operand that carries `%` is a "bare percent" `p`.
- In `sum`: a bare percent as the first product is `p / 100`; as a later product it is `left ± left * p / 100`, where `left` is the running total.
- Anywhere else an operand with `%` is `operand / 100`.
- Running out of input where an operand or `)` is needed is `incomplete`; any other mismatch is `syntax`; a zero divisor is `divide-by-zero`; a non-finite result is `too-large`.

`format`: `Number(value.toPrecision(12))`, with `-0` shown as `0`, then `String`.

- [ ] **Step 4: Run to see them pass**

Run: `node --test tests/*.test.js`
Expected: all tests pass

- [ ] **Step 5: Commit**

```bash
git add package.json .gitignore calculator/calc.js tests/calc.test.js
git commit -m "Calculator: work out sums with percent rules"
```

---

### Task 2: Reading a written or spoken sum

**Files:**
- Modify: `calculator/calc.js`, `docs/superpowers/specs/2026-11-29-calculator-design.md` (decimal-mark rule and number words, per Review Focus 1 and 2)
- Test: `tests/calc.test.js`

**Interfaces:**
- Consumes: nothing new.
- Produces:
  - `normalise(text: string): string | null`, free text to canonical expression, `null` when it cannot be read.
  - `pretty(expr: string): string`, canonical expression to display form.

- [ ] **Step 1: Write the failing tests**

```js
import { normalise, pretty } from '../calculator/calc.js';

test('written symbols', () => {
  assert.equal(normalise('240x18'), '240*18');
  assert.equal(normalise('240 × 18 %'), '240*18%');
  assert.equal(normalise('2 X 3'), '2*3');
  assert.equal(normalise('2·3'), '2*3');
  assert.equal(normalise('7 : 2'), '7/2');
  assert.equal(normalise('7 ÷ 2'), '7/2');
  assert.equal(normalise('5 – 3'), '5-3');
  assert.equal(normalise('5 − 3'), '5-3');
  assert.equal(normalise('(2+3)*4'), '(2+3)*4');
  assert.equal(normalise('2 + 2 ='), '2+2');
});

test('decimal and thousands marks', () => {
  assert.equal(normalise('12,5 + 3'), '12.5+3');
  assert.equal(normalise('0,125'), '0.125');
  assert.equal(normalise('1,25'), '1.25');
  assert.equal(normalise('1,000 + 1'), '1000+1');
  assert.equal(normalise('12,345'), '12345');
  assert.equal(normalise('1.000,50'), '1000.50');
  assert.equal(normalise('1,000.50'), '1000.50');
  assert.equal(normalise('1.000.000'), '1000000');
  assert.equal(normalise('1,000,000'), '1000000');
  assert.equal(normalise('3.5'), '3.5');
  assert.equal(normalise('1.000'), '1.000');
});

test('spoken sums in English', () => {
  assert.equal(normalise('240 times 18'), '240*18');
  assert.equal(normalise('240 multiplied by 18'), '240*18');
  assert.equal(normalise('10 divided by 4'), '10/4');
  assert.equal(normalise('6 over 3'), '6/3');
  assert.equal(normalise('18 percent of 240'), '18%*240');
  assert.equal(normalise('50 per cent'), '50%');
  assert.equal(normalise('7 plus 8 minus 2'), '7+8-2');
  assert.equal(normalise('What is 2 plus 2?'), '2+2');
  assert.equal(normalise('12 point 5 times 2'), '12.5*2');
});

test('number words up to ninety-nine', () => {
  assert.equal(normalise('two plus two'), '2+2');
  assert.equal(normalise('ten divided by four'), '10/4');
  assert.equal(normalise('twenty one plus 2'), '21+2');
  assert.equal(normalise('twenty-one times three'), '21*3');
  assert.equal(normalise('three point five times two'), '3.5*2');
  assert.equal(normalise('ninety nine minus nineteen'), '99-19');
});

test('unreadable text gives null', () => {
  for (const t of ['', '   ', 'hello', '12 apples', '2 + + 3', '5 /', 'x', '1 000', '2 3'])
    assert.equal(normalise(t), null, JSON.stringify(t));
});

test('pretty', () => {
  assert.equal(pretty('240*18%'), '240 × 18 %');
  assert.equal(pretty('-5+3'), '−5 + 3');
  assert.equal(pretty('12.5/4'), '12.5 ÷ 4');
  assert.equal(pretty('10-2'), '10 − 2');
  assert.equal(pretty('(2+3)*4'), '(2 + 3) × 4');
  assert.equal(pretty(''), '');
});
```

- [ ] **Step 2: Run to see them fail**

Run: `node --test tests/*.test.js`
Expected: FAIL, `normalise` is not exported

- [ ] **Step 3: Implement `normalise` and `pretty`**

`normalise`, in this order:
1. Lower-case; strip a leading `what is` / `what's`, a trailing `=`, `?`, `equals`, `is`.
2. Replace number words (zero to nineteen, the tens, and tens followed by a unit with a space or hyphen) with digits.
3. Replace phrases, longest first: `multiplied by`, `divided by`, `percent of` and `per cent of` (become `%*`), `per cent`, `percent`, `times`, `plus`, `minus`, `over`, and `point` between two digit groups (becomes `.`).
4. Replace symbols: `×`, `·`, `*`, and `x` between operands become `*`; `÷`, `:`, `/` become `/`; `−`, `–`, `—` become `-`.
5. Anything left other than digits, `.`, `,`, the four operators, `%`, brackets and spaces: return `null`.
6. Read each number with the mark rules:
   - a point is the decimal mark;
   - a comma is the decimal mark, unless it is followed by exactly three digits and preceded by one to three digits that are not just `0`, when it is a thousands separator;
   - with both marks in one number the last is the decimal mark and the others are dropped;
   - the same mark more than once: all are thousands separators.
7. Two numbers separated only by a space: return `null`.
8. Return the canonical string only if `evaluate` does not answer `syntax` or `incomplete`; otherwise `null`.

`pretty`: binary operators get a space each side and become `×`, `÷`, `−`, `+`; a unary minus becomes `−` with no space after; `%` gets a space before.

Update the spec's two lines (decimal mark; spoken words) to match Review Focus 1 and 2.

- [ ] **Step 4: Run to see them pass**

Run: `node --test tests/*.test.js`
Expected: all tests pass

- [ ] **Step 5: Commit**

```bash
git add calculator/calc.js tests/calc.test.js docs/superpowers/specs/2026-11-29-calculator-design.md
git commit -m "Calculator: read written and spoken sums"
```

---

### Task 3: Keys, display and remembering

**Files:**
- Modify: `calculator/calc.js`
- Test: `tests/calc.test.js`

**Interfaces:**
- Consumes: `evaluate`, `format`, `normalise`, `pretty`.
- Produces:
  - `State = { expr: string, done: boolean, note: null | 'written' | 'unreadable', raw: string }`
  - `createState(): State`, all empty.
  - `press(state: State, key: string): State`. `key` is one of `0`-`9`, `.`, `+`, `-`, `*`, `/`, `%`, `=`, `back`, `clear`. Never mutates.
  - `write(state: State, text: string): State`
  - `view(state: State): { label: string, line: string, answer: string }`
  - `save(state: State): string` and `restore(json: string | null): State`

- [ ] **Step 1: Write the failing tests**

```js
import { createState, press, write, view, save, restore } from '../calculator/calc.js';

const run = (keys, from = createState()) => keys.reduce(press, from);

test('typing a sum shows a live answer', () => {
  const s = run(['2', '4', '0', '*', '1', '8', '%']);
  assert.equal(s.expr, '240*18%');
  assert.deepEqual(view(s), { label: '', line: '240 × 18 %', answer: '43.2' });
});

test('empty calculator shows the hint and zero', () => {
  assert.deepEqual(view(createState()), { label: 'Swipe to move, pinch to press', line: '', answer: '0' });
});

test('an unfinished sum shows the answer so far', () => {
  assert.equal(view(run(['2', '4', '0', '*'])).answer, '240');
  assert.equal(view(run(['2', '+', '3', '*'])).answer, '5');
  assert.equal(view(run(['-'])).answer, '0');
});

test('equals keeps the answer', () => {
  const s = run(['2', '+', '3', '=']);
  assert.equal(s.done, true);
  assert.equal(run(['5'], s).expr, '5');
  assert.equal(run(['+', '1'], s).expr, '5+1');
  assert.equal(run(['%'], s).expr, '5%');
  assert.equal(run(['.'], s).expr, '0.');
  assert.deepEqual(run(['='], run(['2', '+'])), run(['2', '+']));
});

test('entry rules', () => {
  assert.equal(run(['0', '5']).expr, '5');
  assert.equal(run(['0', '.', '5']).expr, '0.5');
  assert.equal(run(['.', '5']).expr, '0.5');
  assert.equal(run(['1', '.', '2', '.']).expr, '1.2');
  assert.equal(run(['5', '+', '*']).expr, '5*');
  assert.equal(run(['5', '.', '+']).expr, '5+');
  assert.equal(run(['%']).expr, '');
  assert.equal(run(['*']).expr, '');
  assert.equal(run(['-', '5']).expr, '-5');
  assert.equal(run(['5', '%', '7']).expr, '5%');
  assert.equal(run(['5', '%', '%']).expr, '5%');
  assert.equal(run(['5', '+', '0', '0', '7']).expr, '5+7');
});

test('back and clear', () => {
  assert.equal(run(['1', '2', 'back']).expr, '1');
  assert.equal(run(['back']).expr, '');
  assert.deepEqual(run(['1', '2', 'clear']), createState());
  const s = run(['2', '+', '3', '=', 'back']);
  assert.equal(s.expr, '2+');
  assert.equal(s.done, false);
});

test('messages in place of the answer', () => {
  assert.equal(view(run(['5', '/', '0'])).answer, "Can't divide by 0");
  assert.equal(view({ ...createState(), expr: '9e+307*100' }).answer, 'Too large');
});

test('writing a sum', () => {
  const s = write(createState(), '12,5 + 3');
  assert.deepEqual(s, { expr: '12.5+3', done: true, note: 'written', raw: '12,5 + 3' });
  assert.deepEqual(view(s), { label: 'Read from your writing', line: '12.5 + 3', answer: '15.5' });
  assert.equal(run(['*', '2'], s).expr, '15.5*2');
  assert.equal(run(['*', '2'], s).note, null);
});

test('unreadable writing calculates nothing and the next key starts fresh', () => {
  const s = write(run(['7', '+', '1']), 'hello there');
  assert.deepEqual(s, { expr: '', done: false, note: 'unreadable', raw: 'hello there' });
  assert.deepEqual(view(s), { label: "Couldn't read that", line: 'hello there', answer: '—' });
  assert.deepEqual(run(['7'], s), { expr: '7', done: false, note: null, raw: '' });
  assert.equal(view(write(createState(), 'x'.repeat(80))).line.length <= 40, true);
});

test('remembering survives damage', () => {
  const s = run(['2', '+', '3', '=']);
  assert.deepEqual(restore(save(s)), { expr: '2+3', done: true, note: null, raw: '' });
  for (const bad of [null, '', 'not json', '{}', '{"expr":5}', '{"expr":"2+abc","done":false}', '[1,2]', '{"expr":"2+","done":"yes"}'])
    assert.deepEqual(restore(bad), createState(), String(bad));
  assert.deepEqual(restore('{"expr":"2+","done":false}'), { expr: '2+', done: false, note: null, raw: '' });
});
```

- [ ] **Step 2: Run to see them fail**

Run: `node --test tests/*.test.js`
Expected: FAIL, `createState` is not exported

- [ ] **Step 3: Implement the state functions**

Rules the tests do not fully determine:
- Any key pressed while `note` is `'unreadable'` first resets to `createState()`, then applies. Any key clears `note` and `raw`.
- Digit after `=`: new sum. Operator or `%` after `=`: continue from `format(answer)`; ignored if the finished sum has no numeric answer. `.` after `=`: new sum `0.`.
- A digit typed onto a number that is exactly `0` replaces it.
- An operator after an operator replaces it. A trailing `.` is dropped before an operator or `%`.
- `-` is the only operator allowed on an empty sum.
- Digits and `.` directly after `%` or `)` are ignored. `%` is allowed only after a digit or `)`.
- `back` on a finished sum reopens it and removes the last character.
- `=` does nothing unless `evaluate(expr)` is `ok`.
- `view().answer`: `format(value)` when `ok`; `Can't divide by 0`; `Too large`; for `incomplete` or `syntax`, the answer of the longest prefix that evaluates, else `0`; `—` when `note` is `'unreadable'`.
- `view().line` for unreadable text is `raw` trimmed and cut to 40 characters with `…` as the last one.
- `save` stores only `expr` and `done`. `restore` accepts only an object whose `expr` is a string of canonical characters and whose `done` is a boolean; `done` is kept only if `evaluate(expr)` is `ok`.

- [ ] **Step 4: Run to see them pass**

Run: `node --test tests/*.test.js`
Expected: all tests pass

- [ ] **Step 5: Commit**

```bash
git add calculator/calc.js tests/calc.test.js
git commit -m "Calculator: key presses, display text and remembering"
```

---

### Task 4: The page

**Files:**
- Create: `calculator/index.html`, `calculator/app.js`, `calculator/icon.png`, `calculator/favicon.png`, `calculator/.well-known/icon.png`, `calculator/.well-known/meta-wearables-manifest.json`
- Test: `tests/check-calculator.mjs`

**Interfaces:**
- Consumes: `createState`, `press`, `write`, `view`, `save`, `restore` from `./calc.js`.
- Produces, for the check script: element ids `label`, `line`, `answer`, `pencil`; keys are `button[data-key]` with the `key` values of Task 3; the pad container has id `pad`.

- [ ] **Step 1: Write the failing browser check**

`tests/check-calculator.mjs` serves the repository root on a random local port, opens `/calculator/` in headless Chrome (`--enable-spatial-navigation`, viewport 600 × 600, executable from `CHROME_PATH` or `/usr/bin/google-chrome`), prints `PASS`/`FAIL` lines and exits non-zero on any failure. It takes an optional screenshot directory as its first argument. Checks:

1. No overflow: `scrollWidth` and `scrollHeight` are at most 600, and every key, `#label`, `#line`, `#answer` lies inside 0..600.
2. Focus starts on `button[data-key="5"]`.
3. Every one of the 20 controls can be reached from 5 with arrow keys alone, following the grid `[clear back % /] [7 8 9 *] [4 5 6 -] [1 2 3 +] [pencil 0 . =]`.
4. Arrow keys and Enter for `2 4 0 * 1 8 %` give `#line` `240 × 18 %` and `#answer` `43.2`. Each Enter counts once.
5. `=` then `5` gives `#line` `5`.
6. Typing `12,5 + 3` into `#pencil` and dispatching `change` gives `#label` `Read from your writing`, `#line` `12.5 + 3`, `#answer` `15.5`; the field is empty again and still focused.
7. Typing `two plus two` and dispatching only `input` gives `#answer` `4` within 1.5 s.
8. `hello` gives `#label` `Couldn't read that`, `#line` `hello`, `#answer` `—`.
9. After pressing `7 8` and reloading, `#line` is `78` and `localStorage` has `calculator:state`.
10. With `calculator:state` set to `not json` before load, the page shows the hint and `0`.
11. A 30-digit answer keeps `#answer` inside the display.
12. The manifest answers as JSON with `name` `Calculator` and `version` 1; its icon answers beside the manifest and beside the page.
13. No page errors, console errors or failed requests.

- [ ] **Step 2: Run to see it fail**

Run: `npm install && node tests/check-calculator.mjs`
Expected: FAIL, `/calculator/` answers 404

- [ ] **Step 3: Build the page**

`index.html`:
- Head as in Global Constraints; title and `application-name` `Calculator`; PNG favicon; `<script type="module" src="app.js">`.
- Layout as the approved sketch: `#label` (small), `#line` (sum), `#answer` (large), all right-aligned; then `#pad`, a grid of four columns and five rows.
- 19 buttons with `data-key`; `C` is `clear`, the backspace icon is `back`. The pencil cell is `<input id="pencil" type="text" aria-label="Write or say the sum" autocomplete="off" autocapitalize="off" spellcheck="false">` styled as a key with a pencil icon as its background and its own text hidden.
- Colours from the sketch as translucent whites and greens over `#000`: digits white, operators `#7CFFCB`, `=` solid `#7CFFCB` with dark text, quieter outline for `clear`, `back` and the pencil. Focus: `outline: 4px solid #fff; outline-offset: 3px` on `:focus` and `:focus-visible`.
- Root font size `clamp(16px, 4vmin, 24px)`; sizes in `rem`.

`app.js`:
- State from `restore(localStorage.getItem('calculator:state'))`; after every change `render()` and `save`, both storage calls in `try`/`catch`.
- One `click` listener on `#pad` for `button[data-key]`.
- `#pencil`: on `change`, read the value; on `input`, wait 1000 ms and read the value if it has not been read; an empty or whitespace value is ignored; after reading, clear the field.
- `render()` writes the three texts and sets the answer's size class by length: up to 7 characters largest, up to 10, up to 14, then smallest; messages use the smallest but one.
- Focus `button[data-key="5"]` on load.

Manifest: `{ "version": 1, "name": "Calculator", "description": "...", "appearance": { "icon": { "src": "icon.png", "type": "monochrome" }, "theme_color": "#7CFFCB" } }`. Icon: white single-colour glyph on transparent, 256 × 256, same file beside the manifest and beside the page.

- [ ] **Step 4: Run to see it pass, and look at it**

Run: `node --test tests/*.test.js && node tests/check-calculator.mjs /tmp/calc-shots`
Expected: every line `PASS`. Open the screenshots and compare with the sketch.

- [ ] **Step 5: Commit**

```bash
git add calculator tests/check-calculator.mjs package.json package-lock.json
git commit -m "Calculator: page, pencil field, icon and manifest"
```

---

### Task 5: Publish

**Files:**
- Modify: `README.md`

- [ ] **Step 1:** Add the calculator to `README.md`: what it is, its address, how to run `npm test` and `npm run check`.
- [ ] **Step 2:** Run `node --test tests/*.test.js && node tests/check-calculator.mjs`. Expected: all pass.
- [ ] **Step 3:** Commit and push `main`.
- [ ] **Step 4:** After about a minute, fetch `https://xstizzox.github.io/glasses-lab/calculator/`, `calc.js`, `app.js` and the manifest. Expected: status 200 each, the script files served as JavaScript, the test page at the root still answering.
- [ ] **Step 5:** Update the project note `claude/meta-display-glasses-app.md` with the address, what was built and what to test on the glasses.
