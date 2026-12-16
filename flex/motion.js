// Both inputs use the glasses’ motion permission. Ask only on an explicit tap.
// The grant and the short-lived calibration stay in this page, never storage.
let granted = false;
export async function requestMotion() {
  granted = false;
  try {
    const {DeviceOrientationEvent: orientation, DeviceMotionEvent: motion} = window;
    const source = [orientation, motion].find(api => typeof api?.requestPermission === 'function');
    granted = source ? await source.requestPermission() === 'granted'
      : !!orientation || window.RelativeOrientationSensor?.__imuQuatWrapped === true;
  } catch { /* Missing or blocked motion APIs leave manual controls available. */ }
  return granted;
}

const wrap = degrees => (degrees + 540) % 360 - 180;
const dot = (a,b) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2] + a[3]*b[3];

function quaternion(raw,order) {
  if (raw?.length !== 4) return null;
  const [a,b,c,d] = raw;
  if (![a,b,c,d].every(Number.isFinite)) return null;
  const norm = Math.hypot(a,b,c,d);
  if (norm < .5 || norm > 1.5) return null;
  return (order === 'xyzw' ? [a,b,c,d] : [b,c,d,a]).map(v => v / norm);
}

// Project inverse(reference) * sample onto the band's local +Y axis.
// q and -q represent the same pose. Wrapping makes their twists identical.
function twist(reference,sample) {
  const [x,y,z,w] = reference, [X,Y,Z,W] = sample;
  const dy = w*Y - y*W + x*Z - z*X;
  const dw = dot(reference,sample);
  // A large arm swing can make the projected roll ambiguous.
  if (Math.hypot(dy,dw) < Math.SQRT1_2) return NaN;
  return wrap(2 * Math.atan2(dy,dw) * 180 / Math.PI);
}

const STARTUP = 6000, STALE = 1500, MAX_GAP = 300;
export function watchMotion(kind,callback) {
  const host = globalThis.window;
  const wrist = kind === 'wrist';
  const outer = wrist ? 16 : 10, inner = wrist ? 6 : 4;
  const start = performance.now();
  let stopped = false, timer, sensor, order, status;
  let lastTime, lastFrame, lastDelivery, warmUntil, stableSince, reference;
  let calibrated = false, away = false, hold = 0, since, drift = 0;
  let count = 0, degrees = 0;

  function report(next) {
    if (status === next && next === 'settling') return;
    status = next;
    callback({status,count,degrees});
  }
  function stop() {
    if (stopped) return;
    stopped = true;
    clearInterval(timer);
    reference = null;
    if (kind === 'head') host?.removeEventListener?.('deviceorientation',onHead);
    if (sensor) {
      sensor.removeEventListener?.('reading',onWrist);
      sensor.removeEventListener?.('error',unavailable);
      try { sensor.stop(); } catch { /* Device was already disconnected. */ }
      sensor = null;
    }
  }
  function unavailable() {
    if (stopped) return;
    stop();
    degrees = 0;
    report('unavailable');
  }
  function settle(time) {
    calibrated = away = false;
    degrees = hold = drift = 0;
    reference = null;
    warmUntil = time + 300;
    report('settling');
  }

  function sample(value,time,frame) {
    const now = performance.now();
    if (stopped || !Number.isFinite(time) || time < 0 ||
        time > now + 50 || now - time > MAX_GAP || time <= lastTime) return;
    const elapsed = time - lastTime;
    if (lastTime === undefined || lastFrame !== frame || elapsed > MAX_GAP ||
        now - lastDelivery > MAX_GAP) settle(time);
    lastFrame = frame;
    lastTime = time;
    lastDelivery = now;

    if (!calibrated) {
      if (time < warmUntil) return;
      const stable = reference !== null && (wrist
        ? Math.abs(dot(reference,value)) >= Math.cos(3 * Math.PI / 360)
        : Math.abs(wrap(value-reference)) <= 2);
      if (!stable) {
        reference = value;
        stableSince = time;
        return;
      }
      if (time - stableSince < 500) return;
      calibrated = true;
      reference = value;
      report('ready');
      return;
    }

    const angle = wrist ? twist(reference,value) : wrap(value-reference);
    const delta = wrap(angle - drift);
    if (!Number.isFinite(delta) || Math.abs(delta) > 95) return settle(time);
    // Let a resting zero follow slow drift. Freeze it outside the center zone.
    if (!away && Math.abs(delta) <= inner) drift = wrap(drift + delta * elapsed / (2000 + elapsed));
    // Hold one side long enough to arm a return. A fast crossing or a
    // change of side while arming starts a fresh hold.
    const mark = away ? (Math.abs(delta) <= inner ? 1 : 0)
      : Math.abs(delta) >= outer ? Math.sign(delta) : 0;
    let changed = false;
    if (mark !== hold) {
      hold = mark;
      since = time;
    } else if (mark && time - since >= 160) {
      if (away) count++;
      away = !away;
      hold = 0;
      changed = true;
    }
    const rounded = Math.round(delta) || 0;
    if (changed || rounded !== degrees) {
      degrees = rounded;
      report(away ? 'away' : 'ready');
    }
  }

  function onHead(event) {
    const {alpha,timeStamp,absolute} = event;
    if (Number.isFinite(alpha) && alpha >= 0 && alpha <= 360) sample(alpha,timeStamp,absolute);
  }
  function onWrist() {
    if (stopped) return;
    let value,time;
    try {
      value = quaternion(sensor.quaternion,order);
      time = sensor.timestamp;
    } catch { return unavailable(); }
    if (value) sample(value,time,order);
  }
  function poll() {
    if (stopped) return;
    const now = performance.now();
    if (now - (lastDelivery ?? start) >= (lastDelivery === undefined ? STARTUP : STALE)) return unavailable();
    if (!wrist || sensor) return;
    try {
      // The generic browser sensor can describe a different device. Only the
      // glasses' injected wrapper exposes the paired band.
      const Band = host.RelativeOrientationSensor;
      if (Band?.__imuQuatWrapped !== true) {
        if (now - start >= 2500) unavailable();
        return;
      }
      order = Band.__imuQuatOrder ?? 'wxyz';
      if (order !== 'wxyz' && order !== 'xyzw') return unavailable();
      sensor = new Band({sensorId:'emg-wrist'});
      sensor.addEventListener('reading',onWrist);
      sensor.addEventListener('error',unavailable);
      sensor.start();
    } catch { unavailable(); }
  }

  if (!granted || !host || (!wrist && (kind !== 'head' || !host.DeviceOrientationEvent))) {
    queueMicrotask(unavailable);
    return stop;
  }
  timer = setInterval(poll,100);
  if (wrist) poll();
  else {
    try { host.addEventListener('deviceorientation',onHead); }
    catch { unavailable(); }
  }
  if (!stopped) report('settling');
  return stop;
}
