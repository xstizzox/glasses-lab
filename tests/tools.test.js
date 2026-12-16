import test from 'node:test';
import assert from 'node:assert/strict';
import { science, scientific, trade } from '../calculator/tools.js';

function near(actual, expected) {
  const tolerance = 1e-12 * Math.max(1, Math.abs(expected));
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} vs ${expected}`);
}

test('all 12 science keys map to distinct working operations', () => {
  assert.equal(science.length, 12);
  assert.equal(new Set(science.map(({ id }) => id)).size, 12);
  for (const { id, label, title } of science) {
    assert.ok(label && title);
    assert.ok(Number.isFinite(scientific(id, 2)));
  }
  assert.equal(scientific('sqrt', 16), 4);
  assert.equal(scientific('square', -3), 9);
  assert.equal(scientific('cube', -3), -27);
  assert.equal(scientific('abs', -9), 9);
  assert.equal(scientific('negate', -9), 9);
  assert.equal(scientific('negate', 0), 0);
  assert.equal(scientific('reciprocal', -4), -0.25);
  assert.equal(scientific('log10', 1000), 3);
  near(scientific('ln', Math.E), 1);
  near(scientific('exp', 1), Math.E);
});

test('degree trig respects quadrants, repeated turns, exact zeros and poles', () => {
  near(scientific('sin', 30), 0.5);
  near(scientific('sin', -390), -0.5);
  near(scientific('cos', 480), -0.5);
  near(scientific('tan', 135), -1);
  near(scientific('tan', 225), 1);
  assert.equal(scientific('sin', -180), 0);
  assert.equal(scientific('cos', 270), 0);
  assert.equal(scientific('tan', 360), 0);
  assert.equal(scientific('sin', -90), -1);
  for (const degrees of [-450, -270, -90, 90, 270, 450]) {
    assert.throws(() => scientific('tan', degrees), RangeError);
  }
  assert.ok(scientific('tan', 89.999999) > 5e7);
  assert.ok(scientific('tan', 90.000001) < -5e7);
});

test('scientific functions reject invalid domains, overflow and bad inputs', () => {
  for (const [id, input] of [
    ['sqrt', -1], ['reciprocal', -0], ['log10', 0], ['ln', -1], ['exp', 710],
    ['cube', 1e200], ['square', 1e200], ['abs', NaN], ['sin', Infinity],
    ['negate', '2'], ['none', 0],
  ]) assert.throws(() => scientific(id, input), RangeError);
});

test('discount and share expose both parts of the original price', () => {
  assert.deepEqual(trade('discount', 120, 25), { result: 90, detail: 30, detailLabel: 'Saved' });
  assert.deepEqual(trade('share', 120, 25), { result: 30, detail: 90, detailLabel: 'Remainder' });
  assert.equal(trade('discount', 50, 100).result, 0);
  assert.equal(trade('share', 10, 0).detail, 10);
  near(trade('discount', 9.99, 12.5).result, 8.74125);
});

test('reverse VAT removes only the included tax', () => {
  const gross = trade('tax-add', 100, 19);
  assert.deepEqual(gross, { result: 119, detail: 19, detailLabel: 'Tax' });
  const net = trade('tax-remove', gross.result, 19);
  near(net.result, 100);
  near(net.detail, 19);
  assert.equal(net.detailLabel, 'Tax');
  near(trade('tax-remove', trade('tax-add', 12.34, 7.5).result, 7.5).result, 12.34);
});

test('split adds one tip before dividing the bill without rounding', () => {
  assert.deepEqual(trade('tip', 80, 15), { result: 92, detail: 12, detailLabel: 'Tip' });
  assert.deepEqual(trade('split', 80, 15, 3), { result: 92 / 3, detail: 92, detailLabel: 'Total incl. tip' });
  assert.equal(trade('split', 80, 0).result, 80);
  assert.equal(trade('split', 999, 0, 999).result, 1);
});

test('markup uses cost and margin uses selling price', () => {
  assert.deepEqual(trade('markup', 80, 20), { result: 96, detail: 16, detailLabel: 'Profit' });
  assert.deepEqual(trade('margin', 80, 20), { result: 100, detail: 20, detailLabel: 'Profit' });
  assert.equal(trade('markup', 20, 200).result, 60);
  near(trade('margin', 80, 99.9).result, 80000);
});

test('invalid amounts, rates, group sizes and overflow never produce a quote', () => {
  for (const people of [-1, 0, 1.5, 1000, null, NaN, Infinity, '3']) {
    assert.throws(() => trade('split', 100, 10, people), RangeError);
  }
  for (const args of [
    ['share', -1, 10], ['tip', Infinity, 10], ['tax-add', 100, -1], ['tip', 100, NaN],
    ['discount', 10, 101], ['share', 10, 101], ['margin', 10, 100], ['margin', 10, 110],
    ['markup', Number.MAX_VALUE, 100], ['tax-add', 10, '5'], ['none', 5, 0],
  ]) assert.throws(() => trade(...args), RangeError);
});
