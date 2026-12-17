// These are guide bands for the exercise, not measurements of joint range.
// Use the same boundaries for scoring, the coloured scales and the text.
const limits = {
  head:  { centre:4, low:10, high:25, far:32, span:45, level:5, warn:10, tiltSpan:20 },
  wrist: { centre:6, low:16, high:50, far:65, span:80, level:8, warn:15, tiltSpan:30 },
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

export function targetFor(kind, cue) {
  const l = limits[kind];
  const cuts = [-l.span,-l.far,-l.high,-l.low,-l.centre,l.centre,l.low,l.high,l.far,l.span];
  const bands = [];
  for (let i=1;i<cuts.length;i++) {
    const min = cuts[i-1], max = cuts[i];
    const level = turnBand(kind,cue,(min+max)/2);
    if (bands.at(-1)?.level === level) bands.at(-1).max = max;
    else bands.push({min,max,level});
  }
  return {
    ...l, bands,
    title: kind === 'wrist' && cue.target ? 'Roll either way' : cue.title,
    label: kind === 'wrist' && !cue.i ? 'Thumb up, forearm level'
      : cue.target ? 'Target '+l.low+'°–'+l.high+'°' : 'Centre ±'+l.centre+'°',
  };
}

export function assess(kind, cue, sample) {
  const l = limits[kind], head = kind === 'head';
  // Score in the same whole degrees shown on the display, symmetrically.
  const degrees = Math.sign(sample.degrees)*Math.round(Math.abs(sample.degrees)) || 0;
  const tilt = Math.round(sample.tilt);
  const turn = turnBand(kind,cue,degrees);
  const lean = tilt <= l.level ? 'green' : tilt <= l.warn ? 'yellow' : 'red';
  const size = Math.abs(degrees);
  let level = turn, message;
  if (turn === 'red') {
    message = head && degrees * (cue.target || cue.before) < -l.centre
      ? (cue.target ? 'Wrong way' : 'Past centre') : 'Ease back';
  } else if (lean !== 'green') {
    level = lean;
    message = head ? 'Level your head' : 'Steady your arm';
  } else if (turn === 'green') {
    message = cue.target ? 'On target' : 'Centred';
  } else if (!cue.target) message = head ? (degrees < 0 ? 'Ease right' : 'Ease left') : 'Thumb up';
  else if (size > l.high) message = 'Ease back';
  else message = head ? (cue.target < 0 ? 'Go left' : 'Go right') : 'Roll gently';
  return {degrees, tilt, turn, lean, level, message};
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
