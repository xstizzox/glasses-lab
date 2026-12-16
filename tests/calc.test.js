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

// --- Reading a written or spoken sum ---------------------------------------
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
  assert.equal(pretty('240*'), '240 ×');
  assert.equal(pretty('1e+21+1'), '1e+21 + 1');
});

// --- Keys, display and remembering ------------------------------------------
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

// --- Found in the final review ----------------------------------------------
test('dictation habits: percent sign with "of", and a full stop at the end', () => {
  assert.equal(normalise('18% of 240'), '18%*240');
  assert.equal(normalise('20 % of 50'), '20%*50');
  assert.equal(normalise('Two plus two.'), '2+2');
  assert.equal(normalise('12.5 + 3.'), '12.5+3');
  assert.equal(normalise('What’s 15 percent of 80?'), '15%*80');
});
test('pencil never silently merges malformed digit groups', () => {
  for (const bad of ['1.2.3', '1,,0', '1,2.3', '1.234.56', '1,000,2 + 5']) {
    assert.equal(normalise(bad), null, bad);
  }
  assert.equal(normalise('1,234,567.89'), '1234567.89');
  assert.equal(normalise('1.234.567,89'), '1234567.89');
});
