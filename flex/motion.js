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

const DEG = 180 / Math.PI;
const wrap = degrees => (degrees + 540) % 360 - 180;
const dot = (a,b) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2] + a[3]*b[3];

// W3C deviceorientation is intrinsic Z-X'-Y''. Convert the whole attitude
// before comparing poses, since alpha and gamma overlap near beta = 90°.
function headQuaternion(alpha,beta,gamma) {
  if (![alpha,beta,gamma].every(Number.isFinite) || alpha < 0 || alpha > 360 ||
      Math.abs(beta) > 180 || Math.abs(gamma) > 90) return null;
  const a = alpha/(2*DEG), b = beta/(2*DEG), g = gamma/(2*DEG);
  const ca = Math.cos(a), cb = Math.cos(b), cg = Math.cos(g);
  const sa = Math.sin(a), sb = Math.sin(b), sg = Math.sin(g);
  return [
    ca*sb*cg - sa*cb*sg,
    ca*cb*sg + sa*sb*cg,
    sa*cb*cg + ca*sb*sg,
    ca*cb*cg - sa*sb*sg,
  ];
}

function bandQuaternion(raw,order) {
  if (raw?.length !== 4) return null;
  const [a,b,c,d] = raw;
  if (![a,b,c,d].every(Number.isFinite)) return null;
  const norm = Math.hypot(a,b,c,d);
  if (norm < .5 || norm > 1.5) return null;
  return (order === 'xyzw' ? [a,b,c,d] : [b,c,d,a]).map(v => v / norm);
}

// For the glasses use sample * inverse(reference) about world +Z. Positive
// yaw turns left, so invert it for screen coordinates. For the band use
// inverse(reference) * sample about local +Y along the forearm. The two
// products differ only by the sign of the cross product.
function measure(reference,sample,wrist) {
  const [x,y,z,w] = reference, [X,Y,Z,W] = sample;
  const sign = wrist ? -1 : 1;
  const dx = w*X - x*W + sign*(y*Z-z*Y);
  const dy = w*Y - y*W + sign*(z*X-x*Z);
  const dz = w*Z - z*W + sign*(x*Y-y*X);
  const dw = dot(reference,sample);
  const axis = wrist ? dy : -dz;
  const along = Math.hypot(axis,dw), across = Math.hypot(dx,wrist ? dz : dy);
  if (along < 1e-6) return null; // An inverted axis has no unique twist.
  return {
    degrees: wrap(2 * Math.atan2(axis,dw) * DEG),
    tilt: 2 * Math.atan2(across,along) * DEG,
  };
}

const STARTUP = 6000, MAX_GAP = 300;
export function watchMotion(kind,callback) {
  const host = globalThis.window;
  const wrist = kind === 'wrist';
  // abs(dot) is cos(half the separation), including for q and -q.
  const stable = Math.cos((wrist ? 3 : 2) / (2*DEG));
  const start = performance.now();
  let stopped = false, timer, sensor, order;
  let lastTime, lastFrame, lastDelivery, previous, warmUntil, stableSince, reference;
  let calibrated = false;

  function stop() {
    if (stopped) return;
    stopped = true;
    clearInterval(timer);
    reference = previous = null;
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
    callback({status:'unavailable'});
  }

  function sample(value,time,frame) {
    const now = performance.now();
    if (stopped || !Number.isFinite(time) || time < start ||
        time > now + 50 || now - time > MAX_GAP || time <= lastTime) return;
    if (lastTime === undefined || lastFrame !== frame || time - lastTime > MAX_GAP ||
        now - lastDelivery > MAX_GAP || now - lastTime > MAX_GAP) {
      // Never silently adopt a turned head or rolled arm as a new centre.
      if (calibrated) return unavailable();
      warmUntil = time + 300;
      reference = null;
    }
    lastFrame = frame;
    lastTime = time;
    lastDelivery = now;

    if (!calibrated) {
      if (time < warmUntil) return;
      if (!reference || Math.abs(dot(reference,value)) < stable) {
        reference = value;
        stableSince = time;
        return;
      }
      if (time - stableSince < 500) return;
      calibrated = true;
      reference = value;
    } else if (Math.abs(dot(previous,value)) < Math.cos(95/(2*DEG))) {
      return unavailable(); // Abrupt frame jump, e.g. late wrist mirroring.
    }
    previous = value;
    const reading = measure(reference,value,wrist);
    if (!reading) return unavailable();
    // Report stationary samples too. The caller times holds from fresh data.
    callback({status:'ready',...reading,time});
  }

  function onHead(event) {
    const {alpha,beta,gamma,timeStamp,absolute} = event;
    const value = headQuaternion(alpha,beta,gamma);
    if (value) sample(value,timeStamp,absolute);
  }
  function onWrist() {
    if (stopped) return;
    let value,time;
    try {
      value = bandQuaternion(sensor.quaternion,order);
      time = sensor.timestamp;
    } catch { return unavailable(); }
    if (value) sample(value,time,order);
  }
  function poll() {
    if (stopped) return;
    const now = performance.now();
    if (calibrated ? now - Math.min(lastDelivery,lastTime) >= MAX_GAP : now - start >= STARTUP) return unavailable();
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
  timer = setInterval(poll,50);
  if (wrist) poll();
  else {
    try { host.addEventListener('deviceorientation',onHead); }
    catch { unavailable(); }
  }
  if (!stopped) callback({status:'settling'});
  return stop;
}
