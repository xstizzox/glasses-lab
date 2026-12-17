// These are guide bands for the exercise, not measurements of joint range.
// The display and scoring use the same thresholds.
const limits = {
  head:  { centre:4, low:10, high:25, far:32, level:5, warn:10 },
  wrist: { centre:6, low:16, high:50, far:65, level:8, warn:15 },
};
const DWELL = 240;

function turnBand(kind, cue, angle) {
  const {centre, low, high, far} = limits[kind];
  const size = Math.abs(angle);
  const direction = cue.target || cue.before;
  if (kind === 'head' && direction && angle * direction < -centre) return 'red';
  if (size > far) return 'red';
  if (cue.target) return size >= low && size <= high ? 'green' : 'yellow';
  return size <= centre ? 'green' : 'yellow';
}

export function assess(kind, cue, sample) {
  const l = limits[kind], head = kind === 'head';
  // Score in the same whole degrees shown on the display, symmetrically.
  const degrees = Math.sign(sample.degrees)*Math.round(Math.abs(sample.degrees)) || 0;
  const tilt = Math.round(sample.tilt);
  const turn = turnBand(kind,cue,degrees);
  const lean = tilt <= l.level ? 'green' : tilt <= l.warn ? 'yellow' : 'red';
  const size = Math.abs(degrees);
  const level = turn === 'red' || lean === 'green' ? turn : lean;
  const wrongSide = head && degrees * (cue.target || cue.before) < -l.centre;
  const tooFar = size > (cue.target ? l.high : l.centre);
  return {degrees, tilt, turn, lean, level, wrongSide, tooFar};
}

// Follow the cue on screen. Only a steady target followed by a steady
// centre during the matching return can score, once per pair of cues.
export function createTracker(kind) {
  let count = 0, armed, hold, since, lastTime, credited;
  return {
    update(cue,sample) {
      const result = assess(kind,cue,sample);
      const {time} = sample;
      if (time <= lastTime || time - lastTime > 300 || result.level === 'red') {
        armed = hold = undefined;
      }
      lastTime = time;
      if (result.level === 'green') {
        const mark = cue.i + ':' + (cue.target ? Math.sign(result.degrees) : 0);
        if (mark !== hold) {
          hold = mark;
          since = time;
        }
        if (time - since >= DWELL) {
          if (cue.target) armed = cue.i;
          else if (armed === cue.i - 1 && credited !== cue.i) {
            credited = cue.i;
            count++;
            armed = undefined;
          }
        }
      } else hold = undefined;
      return {...result, count};
    },
  };
}
