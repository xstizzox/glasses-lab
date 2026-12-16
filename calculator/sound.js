// Pitches in Hz, durations in seconds. Generate each cue locally.
const cues = {
  tick:   {start:2050, end:1200, peak:.052, duration:.023},
  click:  {start:1290, end: 560, peak:.085, duration:.042},
  result: {start:1050, end: 880, peak:.070, duration:.110},
};

let context, latest = 0;

// Release the output when muted or hidden. A later gesture starts it again.
export function stopSound() {
  const previous = context;
  latest++;
  context = null;
  if (previous && previous.state !== 'closed') previous.close().catch(() => {});
}

export async function playSound(name) {
  if (document.hidden) return;
  const request = ++latest;
  try {
    const audio = context ??= new AudioContext({latencyHint:'interactive'});
    if (audio.state !== 'running') {
      await audio.resume();
      // Never replay a queue of old swipes after audio becomes available.
      if (request !== latest || audio !== context || document.hidden) return;
    }
    const {start,end,peak,duration} = cues[name];
    const tone = audio.createOscillator();
    const volume = audio.createGain();
    const t = audio.currentTime;
    tone.frequency.setValueAtTime(start,t);
    tone.frequency.exponentialRampToValueAtTime(end,t + .009);
    volume.gain.setValueAtTime(0,t);
    volume.gain.linearRampToValueAtTime(peak,t + .0015);
    volume.gain.exponentialRampToValueAtTime(.0001,t + duration);
    tone.connect(volume);
    volume.connect(audio.destination);
    tone.start(t);
    tone.stop(t + duration);
    return true;
  } catch {
    // Sound is optional. Only report failure for the current gesture.
    if (request === latest) {
      stopSound();
      return false;
    }
  }
}
