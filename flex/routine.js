// A break is timed even when motion data is unavailable. No exercise target
// depends on a reading or on how far or fast a person moves.
export const STEP_MS = 20_000;
export const moves = {
  head: {
    title: 'Head turns', hint: 'A gentle turn to each side',
    cues: [
      [0, 'Face forward', 'Relax your shoulders.', 0],
      [3, 'Turn left slowly', 'Only as far as feels easy.', -1],
      [7, 'Back to centre', 'Let your shoulders stay still.', 0],
      [11, 'Turn right slowly', 'Keep the movement small.', 1],
      [15.5, 'Back to centre', 'Look ahead and relax.', 0],
    ],
  },
  wrist: {
    title: 'Wrist rolls', hint: 'Turn your palm and return',
    cues: [
      [0, 'Rest your elbow', 'Thumb up, forearm level.', 0],
      [3, 'Turn palm up', 'Keep your elbow still.', 1],
      [7, 'Return slowly', 'Bring your thumb back up.', 0],
      [11, 'Turn palm up', 'Stay in a comfortable range.', 1],
      [15.5, 'Return slowly', 'Bring your thumb back up.', 0],
    ],
  },
  hands: {
    title: 'Hand stretch', hint: 'Open and relax your fingers',
    cues: [
      [0, 'Relax your hands', 'Let your fingers rest loosely.', 0],
      [3, 'Open both hands', 'Gently spread your fingers.', 1],
      [7, 'Relax your hands', 'Pinch Log to confirm the stretch.', 0],
      [11, 'Open both hands', 'Keep your wrists relaxed.', 1],
      [15.5, 'Relax your hands', 'Pinch Log to confirm the stretch.', 0],
    ],
  },
};
export const routines = [
  { title: 'Desk reset', hint: 'Head, wrist and hands', steps: Object.keys(moves) },
  ...Object.entries(moves).map(([id, m]) => ({title: m.title, hint: m.hint, steps: [id]})),
];

export function clock(seconds) {
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
}

export function cueFor(kind, ms) {
  const cues = moves[kind].cues;
  let i = 0;
  while (i + 1 < cues.length && ms >= cues[i + 1][0] * 1000) i++;
  const [start, title, hint, target] = cues[i];
  const before = i ? cues[i - 1][3] : 0;
  const t = Math.max(0, Math.min(1, (ms / 1000 - start) / 2.4));
  return { i, title, hint, target, before, pose: before + (target - before) * (1 - Math.cos(t * Math.PI)) / 2 };
}

export function newBreak(routine, tracking) {
  return { steps: routine.steps, tracking, index: 0, ms: 0, completed: 0, returns: {head: 0, wrist: 0}, tracked: {}, confirmations: new Set() };
}
// A pinch is the same input as a tap or an Enter key. It is an optional
// confirmation during relaxation, never evidence of individual finger motion.
export function confirmStretch(session) {
  if (session.steps[session.index] !== 'hands') return false;
  const {i} = cueFor('hands',session.ms);
  if (i !== 2 && i !== 4 || session.confirmations.has(i)) return false;
  session.confirmations.add(i);
  return true;
}
// Do not award time for skipped or interrupted steps. Changing steps resets
// the clock for the next cue, so a delayed timer can't skip an exercise.
export function nextStep(session, skip = false) {
  if (!skip && session.ms < STEP_MS) return false;
  if (!skip) session.completed++;
  session.index++;
  session.ms = 0;
  return true;
}

export function dayKey(date) {
  const z = n => String(n).padStart(2, '0');
  return date.getFullYear() + '-' + z(date.getMonth()+1) + '-' + z(date.getDate());
}
export function weekKeys(now) {
  return Array.from({length:7}, (_, i) =>
    dayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6 + i)));
}
export function recentDays(log, now) {
  const data = {};
  for (const key of weekKeys(now)) {
    const day = log?.[key];
    if (day && ['seconds','breaks'].every(k => Number.isSafeInteger(day[k]) && day[k] >= 0)) {
      data[key] = {seconds: day.seconds, breaks: day.breaks};
    }
  }
  return data;
}
export function record(log, session, date) {
  const data = recentDays(log, date);
  if (!session.completed || session.index < session.steps.length) return data;
  const day = data[dayKey(date)] ??= {seconds:0, breaks:0};
  day.seconds += session.completed * STEP_MS / 1000;
  if (session.completed === session.steps.length) day.breaks++;
  return data;
}
