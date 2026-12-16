import test from 'node:test';
import assert from 'node:assert/strict';
import { getRates } from '../calculator/rates.js';
import { regions, quickCodes, currencyAmount, currencyName } from '../calculator/currencies.js';
import { settings } from '../calculator/screens.js';

test('six regions cover each currency exactly once and keep every list within five rows', () => {
  assert.equal(regions.length, 6);
  const codes = regions.flatMap(r => r.ranges.flat());
  assert.deepEqual(codes.sort(), Object.keys(getRates().rates).sort());
  for (const {ranges} of regions) {
    assert.ok(ranges.length <= 2);
    for (const list of ranges) assert.ok(list.length > 0 && list.length <= 25);
    assert.deepEqual(ranges.flat(), ranges.flat().sort());
  }
  assert.ok(regions.find(r => r.id === 'middle').ranges[0].includes('AED'));
  assert.match(currencyName('AED'), /Dirham.*Dubai/);
  for (const code of codes) assert.ok(currencyName(code).length > 3, code);
});

test('ten shortcuts keep a fixed first row, the current pair and room for pins', () => {
  const prefs = settings({
    pairs:{fx:{id:'fx', from:'ZWG', to:'KWD'}},
    pins:[{id:'fx',from:'KWD',to:'SAR'}, {id:'fx',from:'ZAR',to:'MYR'}],
  });
  const quick = quickCodes(prefs);
  assert.deepEqual(quick, ['EUR','USD','AED','GBP','CHF','ZWG','KWD','SAR','ZAR','MYR']);
  const defaults = quickCodes(settings());
  assert.equal(new Set(defaults).size, 10);
  assert.deepEqual(defaults.slice(0,5), quick.slice(0,5));
});

test('currency values use local minor units, preserve tiny amounts and fit large numbers', () => {
  assert.equal(currencyAmount(367.25,'AED'), '367.25');
  assert.equal(currencyAmount(2.675,'EUR'), '2.68');
  assert.equal(currencyAmount(1000.12,'JPY'), '1,000');
  assert.equal(currencyAmount(5,'IQD'), '5.000');
  assert.equal(currencyAmount(0.1234,'KWD'), '0.123');
  assert.equal(currencyAmount(-0.00029,'EUR'), '-0.00029');
  assert.equal(currencyAmount(0,'USD'), '0.00');
  assert.match(currencyAmount(Number.MAX_VALUE,'USD'), /^1\.79769e\+308$/);
});
