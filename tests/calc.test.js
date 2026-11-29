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
