import test from 'node:test';
import assert from 'node:assert/strict';
import { convert, groups } from '../calculator/units.js';

function check(group, value, from, expected, to) {
  const actual = convert(value, group, from, to);
  assert.ok(Math.abs(actual - expected) <= 1e-12 * Math.max(1, Math.abs(expected)),
    `${group}: ${value} ${from} gave ${actual} ${to}, expected ${expected}`);
}

test('unit picker has distinct keys and compact, unambiguous labels', () => {
  assert.equal(new Set(groups.map(g => g.id)).size, groups.length);
  for (const { id, title, units } of groups) {
    assert.ok(title.length > 0 && title.length <= 12, id);
    assert.ok(units.length >= 2, id);
    for (const field of ['id', 'label', 'symbol']) {
      assert.equal(new Set(units.map(unit => unit[field])).size, units.length, id);
    }
    for (const unit of units) {
      assert.ok(unit.label.length > 0 && unit.label.length <= 18, unit.label);
      assert.ok(unit.symbol.length > 0 && unit.symbol.length <= 9, unit.symbol);
    }
  }
});

test('temperature conversions include offsets, negative values and absolute zero', () => {
  check('temperature', 0, 'c', 32, 'f');
  check('temperature', -40, 'f', -40, 'c');
  check('temperature', 212, 'f', 373.15, 'k');
  check('temperature', 273.15, 'k', 32, 'f');
  check('temperature', 100, 'f', 37.77777777777778, 'c');
  const minima = { c: -273.15, f: -459.67, k: 0 };
  for (const [from, minimum] of Object.entries(minima)) {
    for (const [to, expected] of Object.entries(minima)) {
      assert.equal(convert(minimum, 'temperature', from, to), expected);
      assert.throws(() => convert(minimum - 0.001, 'temperature', from, to), /absolute zero/);
    }
  }
});

test('length, mass and area use international feet and avoirdupois pounds', () => {
  check('length', 1, 'mi', 1.609344, 'km');
  check('length', 1, 'in', 2.54, 'cm');
  check('length', -2, 'ft', -609.6, 'mm');
  check('mass', 1, 'lb', 0.45359237, 'kg');
  check('mass', 1, 'st', 224, 'oz');
  check('mass', 1, 'tonUS', 0.90718474, 't');
  check('area', 1, 'ft2', 0.09290304, 'm2');
  check('area', 1, 'ac', 4046.8564224, 'm2');
  check('area', 1, 'mi2', 640, 'ac');
  check('area', 1, 'in2', 6.4516, 'cm2');
});

test('US liquid, imperial and kitchen measures use distinct sizes', () => {
  check('volume', 1, 'galUS', 3.785411784, 'l');
  check('volume', 1, 'galImp', 4.54609, 'l');
  check('volume', 1, 'ptUS', 16, 'flozUS');
  check('volume', 1, 'ptImp', 20, 'flozImp');
  check('volume', 1, 'cupUS', 236.5882365, 'ml');
  check('volume', 1, 'cupUS', 16, 'tbspUS');
  check('volume', 1, 'tbspUS', 3, 'tspUS');
});

test('speed, duration and reciprocal fuel economy', () => {
  check('speed', 60, 'mph', 96.56064, 'kmh');
  check('speed', 1, 'kn', 1.852, 'kmh');
  check('speed', 1, 'fts', 0.3048, 'ms');
  check('time', 1.25, 'h', 75, 'min');
  check('time', 1, 'wk', 604800000, 'ms');
  check('fuel', 10, 'l100km', 23.52145833333333, 'mpgUS');
  check('fuel', 10, 'l100km', 28.248093633182214, 'mpgImp');
  check('fuel', 30, 'mpgUS', 7.84048611111111, 'l100km');
  check('fuel', 20, 'kmpl', 5, 'l100km');
  check('fuel', 1, 'mpgUS', 1.200949925504855, 'mpgImp');
  assert.throws(() => convert(0, 'fuel', 'l100km', 'mpgUS'), RangeError);
  assert.throws(() => convert(-1, 'fuel', 'mpgUS', 'mpgImp'), RangeError);
});

test('decimal data rates, binary storage prefixes and bits vs bytes', () => {
  check('data', 1, 'GB', 1e9, 'B');
  check('data', 1, 'GiB', 1073741824, 'B');
  check('data', 1, 'MiB', 1024, 'KiB');
  check('data', 1, 'kB', 8000, 'bit');
  check('dataRate', 100, 'Mbps', 12.5, 'MBps');
  check('dataRate', 1, 'Gbps', 125, 'MBps');
  check('dataRate', 1, 'MiBps', 8.388608, 'Mbps');
});

test('power, energy and pressure use distinct measures', () => {
  check('power', 1, 'hp', 745.69987158227, 'W');
  check('power', 1, 'PS', 735.49875, 'W');
  check('energy', 1, 'kWh', 3600, 'kJ');
  check('energy', 1, 'kcal', 4.184, 'kJ');
  check('energy', 1, 'Btu', 1055.05585262, 'J');
  check('pressure', 1, 'bar', 14.5037737730209, 'psi');
  check('pressure', 1, 'atm', 760, 'Torr');
  check('pressure', 1013.25, 'hPa', 101.325, 'kPa');
});

test('all unit combinations round-trip without display rounding', () => {
  for (const { id, units } of groups) {
    for (const from of units) {
      for (const to of units) {
        const result = convert(23.125, id, from.id, to.id);
        check(id, result, to.id, 23.125, from.id);
      }
    }
  }
});

test('bad input, unrelated units and overflow never produce invalid results', () => {
  for (const value of [NaN, Infinity, -Infinity, '10', null, undefined]) {
    assert.throws(() => convert(value, 'length', 'mi', 'km'), RangeError);
  }
  assert.throws(() => convert(1, 'unknown', 'c', 'f'), RangeError);
  assert.throws(() => convert(1, 'length', 'kg', 'mi'), RangeError);
  assert.throws(() => convert(1, 'length', 'mi', 'toString'), RangeError);
  assert.throws(() => convert(Number.MAX_VALUE, 'power', 'MW', 'W'), /Too large/);
  assert.throws(() => convert(Number.MIN_VALUE, 'power', 'W', 'MW'), /Too small/);
  assert.equal(convert(-0, 'length', 'mi', 'km'), 0);
  assert.equal(convert(Number.MAX_VALUE, 'power', 'kW', 'MW'), Number.MAX_VALUE * 0.001);
});
