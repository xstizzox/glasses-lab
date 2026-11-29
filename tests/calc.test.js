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
