import test from 'node:test';
import assert from 'node:assert/strict';
import {
  STEP_MS, routines, clock, cueFor, newBreak, nextStep, dayKey, weekKeys, recentDays, record,
} from '../flex/routine.js';

const [desk, head, wrist, hands] = routines;
function finish(routine, skip = []) {
  const session = newBreak(routine, false);
  for (const [i, kind] of routine.steps.entries()) {
    session.ms = skip.includes(kind) ? 5500 : STEP_MS;
    assert.equal(nextStep(session, skip.includes(kind)), true);
    assert.equal(session.index, i + 1);
    assert.equal(session.ms, 0);
  }
  return session;
}

test('desk reset lasts a minute and each individual routine lasts 20 seconds', () => {
  assert.deepEqual(desk.steps, ['head', 'wrist', 'hands']);
  assert.equal(STEP_MS, 20000);
  assert.equal(clock(desk.steps.length * STEP_MS / 1000), '1:00');
  assert.deepEqual([head, wrist, hands].map(r => r.steps), [['head'], ['wrist'], ['hands']]);
  assert.deepEqual([0, 9, 20, 59, 61, 600].map(clock), ['0:00', '0:09', '0:20', '0:59', '1:01', '10:00']);
});

test('cue boundaries are inclusive and poses ease from the previous position', () => {
  for (const kind of desk.steps) {
    const targets = [0, kind === 'head' ? -1 : 1, 0, 1, 0];
    for (const [i, ms] of [0, 3000, 7000, 11000, 15500].entries()) {
      const previous = targets[i - 1] ?? 0;
      if (i) assert.equal(cueFor(kind, ms - 1).i, i - 1);
      const cue = cueFor(kind, ms);
      assert.equal(cue.i, i);
      assert.equal(cue.pose, previous);
      assert.ok(Math.abs(cueFor(kind, ms + 1200).pose - (previous + targets[i]) / 2) < 1e-10);
      assert.equal(cueFor(kind, ms + 2400).pose, targets[i]);
    }
    assert.equal(cueFor(kind, STEP_MS).pose, 0);
  }
});

test('early ticks do nothing and a late tick cannot advance multiple steps', () => {
  const session = newBreak(desk, true);
  session.ms = STEP_MS - 1;
  assert.equal(nextStep(session), false);
  assert.equal(session.ms, STEP_MS - 1);
  assert.equal(session.index, 0);
  session.ms = 3 * STEP_MS;
  assert.equal(nextStep(session), true);
  assert.equal(session.index, 1);
  assert.equal(session.completed, 1);
  assert.equal(session.ms, 0);
  assert.equal(nextStep(session), false);
});

test('abandoned and entirely skipped routines earn nothing, partial routines only earn completed time', () => {
  const date = new Date(2026, 11, 16, 12);
  const session = newBreak(desk, false);
  session.ms = STEP_MS;
  nextStep(session);
  assert.deepEqual(record({}, session, date), {});
  assert.deepEqual(record({}, finish(desk, desk.steps), date), {});
  assert.deepEqual(record({}, finish(desk, ['wrist']), date), {
    '2026-12-16': {seconds:40, breaks:0},
  });
});

test('full and partial routines accumulate on the same day without mutating prior totals', () => {
  const date = new Date(2026, 11, 16, 17);
  const log = record({}, finish(desk), date);
  const more = record(log, finish(head), date);
  const total = record(more, finish(desk, ['head', 'hands']), date);
  assert.deepEqual(log['2026-12-16'], {seconds:60, breaks:1});
  assert.deepEqual(more['2026-12-16'], {seconds:80, breaks:2});
  assert.deepEqual(total['2026-12-16'], {seconds:100, breaks:2});
});

test('activity changes date at local midnight and rolls over the year', () => {
  const before = new Date(2026, 11, 31, 23, 59, 59, 999);
  const after = new Date(before.getTime() + 1);
  assert.equal(dayKey(before), '2026-12-31');
  assert.equal(dayKey(after), '2027-01-01');
  const log = record({}, finish(wrist), before);
  assert.deepEqual(record(log, finish(hands), after), {
    '2026-12-31': {seconds:20, breaks:1}, '2027-01-01': {seconds:20, breaks:1},
  });
});

test('the rolling week contains seven local calendar dates including today', () => {
  assert.deepEqual(weekKeys(new Date(2024, 2, 2)), [
    '2024-02-25', '2024-02-26', '2024-02-27', '2024-02-28', '2024-02-29', '2024-03-01', '2024-03-02',
  ]);
  // Europe/Berlin switches to summer time on 29 March 2026.
  assert.deepEqual(weekKeys(new Date(2026, 2, 31, 0, 1)), [
    '2026-03-25', '2026-03-26', '2026-03-27', '2026-03-28', '2026-03-29', '2026-03-30', '2026-03-31',
  ]);
});

test('restoring and recording keep only recent, nonnegative integer day totals', () => {
  const today = new Date(2026, 11, 16, 15);
  const log = {
    '2026-12-09': {seconds:60, breaks:1},
    '2026-12-10': {seconds:40, breaks:0, readings:[20]},
    '2026-12-11': {seconds:-20, breaks:1},
    '2026-12-12': {seconds:20, breaks:0.5},
    '2026-12-13': {seconds:'60', breaks:1},
    '2026-12-14': {seconds:2 ** 53, breaks:1},
    '2026-12-15': {seconds:20},
    '2026-12-16': {seconds:0, breaks:0},
    '2026-12-17': {seconds:20, breaks:1},
  };
  assert.deepEqual(recentDays(null, today), {});
  assert.deepEqual(recentDays(log, today), {
    '2026-12-10': {seconds:40, breaks:0}, '2026-12-16': {seconds:0, breaks:0},
  });
  assert.deepEqual(record(log, finish(hands), today), {
    '2026-12-10': {seconds:40, breaks:0}, '2026-12-16': {seconds:20, breaks:1},
  });
});
