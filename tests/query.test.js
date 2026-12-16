import test from 'node:test';
import assert from 'node:assert/strict';
import { parseConversion } from '../calculator/query.js';
import { groups } from '../calculator/units.js';
import { getRates } from '../calculator/rates.js';

function expect(text, amount, id, from, to) {
  assert.deepEqual(parseConversion(text), { amount, id, from, to }, text);
}

test('pencil reads common written and dictated conversions', () => {
  expect('100 F to C', 100, 'temperature', 'f', 'c');
  expect('20°C → °F', 20, 'temperature', 'c', 'f');
  expect('−40℃->℉', -40, 'temperature', 'c', 'f');
  expect('What is 32 degrees Fahrenheit in Celsius?', 32, 'temperature', 'f', 'c');
  expect('12,5 km in miles', 12.5, 'length', 'km', 'mi');
  expect('10 kg to lb', 10, 'mass', 'kg', 'lb');
  expect('Convert  twenty   pounds to kilograms.', 20, 'mass', 'lb', 'kg');
  expect('(10+5)kg to lbs', 15, 'mass', 'kg', 'lb');
  expect('1 liter to UK gallons', 1, 'volume', 'l', 'galImp');
  expect('1 inch in centimeters', 1, 'length', 'in', 'cm');
  expect('12 in in ft', 12, 'length', 'in', 'ft');
  expect('100 square feet in m2', 100, 'area', 'ft2', 'm2');
  expect('1.000,50 km/h to miles per hour', 1000.5, 'speed', 'kmh', 'mph');
});

test('currencies are limited to supported codes and specific names', () => {
  expect('90 USD to EUR', 90, 'fx', 'USD', 'EUR');
  expect('120 - 25% usd in euros', 90, 'fx', 'USD', 'EUR');
  expect('12 € to US dollars', 12, 'fx', 'EUR', 'USD');
  expect('100 USD to Dubai', 100, 'fx', 'USD', 'AED');
  expect('99 UAE dirhams in euros', 99, 'fx', 'AED', 'EUR');
  assert.equal(parseConversion('5 dirhams to EUR'), null);
  for (const code of Object.keys(getRates().rates)) {
    if (code !== 'EUR') expect('15' + code + '→eur', 15, 'fx', code, 'EUR');
  }
});

test('all displayed units work in either direction by symbol or name', () => {
  for (const { id, units } of groups) {
    for (const [i, source] of units.entries()) {
      const target = units[(i + 1) % units.length];
      for (const field of ['symbol', 'label']) {
        expect(`1 ${source[field]} in ${target[field]}`, 1, id, source.id, target.id);
      }
    }
  }
});

test('case distinguishes power and transfer-rate symbols', () => {
  expect('1 MW to mW', 1, 'power', 'MW', 'mW');
  expect('5 mW to W', 5, 'power', 'mW', 'W');
  expect('2 megawatts in Watts', 2, 'power', 'MW', 'W');
  expect('100 Mbps to MBps', 100, 'dataRate', 'Mbps', 'MBps');
  expect('80 megabits per second in MB/s', 80, 'dataRate', 'Mbps', 'MBps');
});

test('rejects ordinary sums, incomplete or ambiguous input, and unsupported conversions', () => {
  for (const text of [
    null, 2, '', '12,5+2', '4 * 3', '100 km', 'F to C', '20 to F', '1kg to', '1 kg to kg',
    '2+ kg to lb', '1/0 kg to lb', '1..5 kg to lb', '2² kg to lb', '1=kg to lb', '2 kg to ft',
    '2 gallons to L', '2 mpg to L/100 km', '5 mw to W', '5 mbps to Mbps', '3 Gb to MB',
    '2 XYZ to EUR', '1 EUR to BTC', '90 $ to EUR', '12 dollars to EUR', '90 USD to kg',
    '1 lb to kg to g', '50 kg to lb please', '4'.repeat(250) + ' km to mi',
  ]) assert.equal(parseConversion(text), null, String(text));
});
