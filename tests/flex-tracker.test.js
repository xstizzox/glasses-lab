import test from 'node:test';
import assert from 'node:assert/strict';
import { cueFor } from '../flex/routine.js';
import { createTracker } from '../flex/tracker.js';

// Each call holds a reading until the specified point on the routine clock.
// Sensor timestamps have their own origin and advance in at most 50 ms steps.
function samples(kind, start) {
  const tracker = createTracker(kind);
  let ms = start - 50;
  return (end, degrees, tilt = 0) => {
    assert.ok(end > ms);
    let result;
    do {
      ms = Math.min(end, ms + 50);
      result = tracker.update(cueFor(kind, ms), {degrees, tilt, time:ms + 40000});
    } while (ms < end);
    return result;
  };
}

for (const [direction, sign, ms] of [['left', -1, 6000], ['right', 1, 14000]]) {
  test('head feedback distinguishes approaching, correct and excessive turns to the ' + direction, () => {
    const hold = samples('head', ms);
    for (const [i, [angle, level]] of [
      [-5, 'red'], [9, 'yellow'], [10, 'green'], [25, 'green'],
      [26, 'yellow'], [32, 'yellow'], [33, 'red'], [15, 'green'],
    ].entries()) {
      assert.equal(hold(ms + i * 50, angle * sign).level, level, direction + ' ' + angle);
    }
  });
}

test('head tilt changes the feedback independently of correct turn direction', () => {
  const hold = samples('head', 6000);
  assert.equal(hold(6000, -15, 5).level, 'green');
  assert.equal(hold(6050, -15, 6).level, 'yellow');
  assert.equal(hold(6100, -15, 10).level, 'yellow');
  assert.equal(hold(6150, -15, 11).level, 'red');
  assert.equal(hold(6200, -15, 0).level, 'green');
});

test('a sustained turn and neutral return each need 240 ms, with one count per pair', () => {
  const hold = samples('head', 6710);
  assert.equal(hold(6950, -10).count, 0); // exactly 240 ms in the outbound zone
  assert.equal(hold(7200, -4).count, 0);  // first neutral sample at 7000
  assert.equal(hold(7240, -4).count, 1);
  assert.equal(hold(9700, -14).count, 1);
  assert.equal(hold(10950, 0).count, 1);
  assert.equal(hold(15450, 25).count, 1);
  assert.equal(hold(15800, 4).count, 2);
  assert.equal(hold(19950, 0).count, 2);
});

test('short outbound spikes separated by a correction do not add up to a turn', () => {
  const hold = samples('head', 6500);
  hold(6700, -15);
  hold(6750, -5);
  hold(6950, -15);
  assert.equal(hold(10950, 0).count, 0);
});

test('leaving neutral during a return restarts its dwell timer', () => {
  const hold = samples('head', 6000);
  hold(6950, -15);
  hold(7200, 0);
  assert.equal(hold(7250, -7).level, 'yellow');
  assert.equal(hold(7500, 0).count, 0);
  assert.equal(hold(7550, 0).count, 1);
});

test('wrong-way, excessive and tilted head attempts earn no return', () => {
  for (const [angle, tilt] of [[15, 0], [-33, 0], [-15, 11]]) {
    const hold = samples('head', 6000);
    hold(6950, angle, tilt);
    assert.equal(hold(10950, 0).count, 0, 'angle ' + angle + ', tilt ' + tilt);
  }
  const tiltedReturn = samples('head', 6000);
  tiltedReturn(6950, -15);
  assert.equal(tiltedReturn(10950, 0, 11).count, 0);
});

test('a turn can be corrected within its cue but cannot start in a return cue', () => {
  const corrected = samples('head', 5800);
  corrected(6400, 15);
  corrected(6950, -15);
  assert.equal(corrected(7500, 0).count, 1);

  const late = samples('head', 5800);
  late(6950, 0);
  late(9500, -15);
  assert.equal(late(10950, 0).count, 0);
});

test('a missed first return cannot be completed in the second pair', () => {
  const hold = samples('head', 6000);
  hold(10950, -15);
  hold(15450, 0);
  assert.equal(hold(19950, 0).count, 0);
});

test('overshooting past centre invalidates the previously armed return', () => {
  const hold = samples('head', 6000);
  hold(6950, -15);
  assert.equal(hold(7200, 5).level, 'red');
  assert.equal(hold(9000, 0).count, 0);
});

test('a sensor delivery gap cannot count as steady time on target', () => {
  const tracker = createTracker('head');
  const sample = (ms, degrees) => tracker.update(cueFor('head', ms), {degrees, tilt:0, time:ms});
  sample(6500, -15);
  sample(6950, -15);
  for (let ms = 7000; ms <= 7400; ms += 50) assert.equal(sample(ms, 0).count, 0);
});

test('either wrist roll direction works and the neutral range includes six degrees', () => {
  const hold = samples('wrist', 6000);
  assert.equal(hold(6000, -15).level, 'yellow');
  assert.equal(hold(6950, -16, 8).level, 'green');
  assert.equal(hold(7600, -6).count, 1);
  hold(10950, 0);
  assert.equal(hold(15450, 50).level, 'green');
  assert.equal(hold(16300, 7).count, 1);
  assert.equal(hold(16800, 6).count, 2);
});

test('forearm swing does not qualify as a wrist roll or a neutral return', () => {
  const swing = samples('wrist', 6000);
  assert.equal(swing(6000, 30, 8).level, 'green');
  assert.equal(swing(6050, 30, 9).level, 'yellow');
  assert.equal(swing(6100, 30, 15).level, 'yellow');
  assert.equal(swing(6950, 30, 16).level, 'red');
  assert.equal(swing(10950, 0).count, 0);
  swing(15450, 30);
  assert.equal(swing(19950, 0, 16).count, 0);
});

test('rapidly switching roll direction does not meet the wrist dwell time', () => {
  const hold = samples('wrist', 6000);
  for (let ms = 6000; ms < 7000; ms += 50) hold(ms, ms % 100 ? 20 : -20);
  assert.equal(hold(7800, 0).count, 0);
});
