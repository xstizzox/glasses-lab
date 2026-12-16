import test from 'node:test';
import assert from 'node:assert/strict';
import { requestMotion, watchMotion } from '../flex/motion.js';

// The fake clock drives both delivery time and the sensor's monotonic clock.
function device(t) {
  t.mock.timers.enable({apis:['Date','setInterval'],now:10000});
  t.mock.method(performance,'now',() => Date.now());
  class Source {
    events = new Map();
    addEventListener(name,fn) { this.events.set(name,fn); }
    removeEventListener(name,fn) { if (this.events.get(name) === fn) this.events.delete(name); }
    emit(name,data) { this.events.get(name)?.(data); }
  }
  const host = globalThis.window = new Source();
  t.after(() => { delete globalThis.window; });
  host.DeviceOrientationEvent = class {};
  class Band extends Source {
    static __imuQuatWrapped = true;
    constructor(options) { super(); host.band = this; this.options = options; }
    start() { this.running = true; }
    stop() { this.running = false; }
  }
  const reports = [];
  const advance = ms => t.mock.timers.tick(ms);
  const watch = kind => {
    const stop = watchMotion(kind,v => reports.push(v));
    t.after(stop);
    return stop;
  };
  function head(alpha,n=1,absolute=false) {
    for (let i=0;i<n;i++) {
      advance(100);
      host.emit('deviceorientation',{alpha,absolute,timeStamp:Date.now()});
    }
  }
  function wrist(q,n=1) {
    for (let i=0;i<n;i++) {
      advance(100);
      host.band.timestamp = Date.now();
      host.band.quaternion = q;
      host.band.emit('reading');
    }
  }
  return {host,Band,advance,watch,head,wrist,reports,last:()=>reports.at(-1)};
}

test('permission requires an explicit request and uses one shared prompt',async t => {
  const {host,watch,last} = device(t);
  let prompts = 0;
  host.DeviceOrientationEvent.requestPermission = async () => { prompts++; return 'denied'; };
  host.DeviceMotionEvent = {requestPermission:async () => { prompts++; return 'granted'; }};
  assert.equal(await requestMotion(),false);
  watch('head');
  await Promise.resolve();
  assert.equal(last().status,'unavailable');
  assert.equal(host.events.size,0);
  assert.equal(prompts,1);
  delete host.DeviceOrientationEvent.requestPermission;
  assert.equal(await requestMotion(),true);
  assert.equal(prompts,2);
  host.DeviceMotionEvent.requestPermission = () => { throw Error('blocked'); };
  assert.equal(await requestMotion(),false);
  delete globalThis.window;
  assert.equal(await requestMotion(),false);
  watch('wrist');
  await Promise.resolve();
  assert.equal(last().status,'unavailable');
  watch('head');
  await Promise.resolve();
  assert.equal(last().status,'unavailable');
});

test('head settles through jitter, wraps north and counts only sustained returns',async t => {
  const {watch,head,last,host} = device(t);
  assert.equal(await requestMotion(),true);
  const stop = watch('head');
  head(235,4); head(210,3);
  assert.equal(last().status,'settling');
  head(359,7);
  assert.equal(last().status,'ready');
  head(16); head(358,4); // short spike
  head(11); head(347); head(11); // alternating direction
  head(0,4);
  assert.equal(last().count,0);
  head(12,4);
  assert.deepEqual(last(),{status:'away',degrees:13,count:0});
  head(5,4); head(0); head(6,3); // outside the return zone, then a short crossing
  assert.equal(last().status,'away');
  head(1,6);
  assert.equal(last().count,1);
  head(342,4); head(359,5);
  assert.equal(last().count,2);
  stop(); stop();
  assert.equal(host.events.size,0);
});

test('slow zero drift, stale events and late deliveries do not count as returns',async t => {
  const {watch,head,last,host} = device(t);
  await requestMotion();
  const stop = watch('head');
  head(0,12);
  for (let i=1;i<=140;i++) head(i/10);
  for (let i=140;i>=0;i--) head(i/10);
  assert.equal(last().count,0);
  assert.equal(last().status,'ready');
  const late = host.events.get('deviceorientation');
  late({alpha:70,absolute:false,timeStamp:Date.now()-400});
  assert.equal(last().status,'ready');
  stop();
  late({alpha:20,absolute:false,timeStamp:Date.now()+1});
  assert.equal(last().status,'ready');
});

test('frame changes, delivery gaps and null readings cannot finish a movement',async t => {
  const {watch,head,last,advance,host} = device(t);
  await requestMotion();
  watch('head');
  head(10,12); head(35,4); head(10,12,true);
  assert.deepEqual(last(),{status:'ready',degrees:0,count:0});
  head(35,4,true);
  advance(500);
  head(10,12,true);
  assert.equal(last().count,0);
  head(35,4,true);
  head(null,16,true);
  assert.equal(last().status,'unavailable');
  assert.equal(host.events.size,0);
});

test('a silent head stream times out after six seconds',async t => {
  const {watch,last,advance,host} = device(t);
  await requestMotion();
  watch('head');
  advance(5999);
  assert.equal(last().status,'settling');
  advance(1);
  assert.equal(last().status,'unavailable');
  assert.equal(host.events.size,0);
});

test('a silent or blocked band is shut down, with no second permission request',async t => {
  const {host,Band,watch,last,advance} = device(t);
  host.RelativeOrientationSensor = Band;
  let prompts = 0;
  host.DeviceOrientationEvent.requestPermission = async () => { prompts++; return 'granted'; };
  await requestMotion();
  watch('wrist');
  advance(6000);
  assert.equal(last().status,'unavailable');
  assert.equal(host.band.running,false);
  host.RelativeOrientationSensor = class extends Band { start() { throw Error('blocked'); } };
  const cancel = watch('wrist');
  assert.equal(last().status,'unavailable');
  assert.equal(host.band.events.size,0);
  cancel();
  assert.equal(prompts,1);
});

test('a standard orientation sensor is never used for the wrist',async t => {
  const {host,watch,last,advance} = device(t);
  let started = 0;
  host.RelativeOrientationSensor = class { constructor() { started++; } };
  await requestMotion();
  watch('wrist');
  advance(2500);
  assert.equal(last().status,'unavailable');
  assert.equal(started,0);
});

for (const order of ['wxyz','xyzw']) {
  test('band reads '+order+' roll in its local frame and ignores sign flips and arm swing',async t => {
    const {host,Band,watch,last,advance,wrist,reports} = device(t);
    await requestMotion();
    const stop = watch('wrist');
    advance(1600);
    if (order === 'xyzw') Band.__imuQuatOrder = order;
    host.RelativeOrientationSensor = Band;
    advance(100);
    assert.deepEqual(host.band.options,{sensorId:'emg-wrist'});
    const q = (x,y,z,w) => order === 'xyzw' ? [x,y,z,w] : [w,x,y,z];
    // Base rotation around Z, followed by a local X swing or local Y twist.
    const d = Math.SQRT1_2, c = Math.cos(Math.PI/12)*d, s = Math.sin(Math.PI/12)*d;
    const base = q(0,0,d,d);
    wrist(base,12); wrist(q(s,s,c,c),5); wrist(base,5);
    assert.deepEqual(last(),{status:'ready',count:0,degrees:0});
    wrist(q(-s,s,c,c),2); wrist(q(s,-s,-c,-c),3);
    assert.deepEqual(last(),{status:'away',count:0,degrees:30});
    wrist(base,4);
    assert.equal(last().count,1);
    const late = host.band.events.get('reading');
    const before = reports.length;
    stop(); late(); advance(7000);
    assert.equal(host.band.running,false);
    assert.equal(host.band.events.size,0);
    assert.equal(reports.length,before);
  });
}

test('invalid band data and repeated timestamps do not keep a stale stream alive',async t => {
  const {host,Band,watch,last,advance,wrist} = device(t);
  host.RelativeOrientationSensor = Band;
  await requestMotion();
  watch('wrist');
  wrist([1,0,0,0],12);
  const lastGood = host.band.timestamp;
  wrist([0,0,0,0],4);
  wrist([1,0,null,0],4);
  host.band.quaternion = [1,0,0,0];
  host.band.timestamp = lastGood;
  for (let i=0;i<8;i++) { advance(100); host.band.emit('reading'); }
  assert.equal(last().status,'unavailable');
  assert.equal(host.band.running,false);
});

test('cancellation stops wrapper polling and band errors detach the stream',async t => {
  const {host,Band,watch,last,advance,reports} = device(t);
  await requestMotion();
  const cancel = watch('wrist');
  cancel();
  host.RelativeOrientationSensor = Band;
  advance(7000);
  assert.equal(host.band,undefined);
  watch('wrist');
  host.band.emit('error');
  assert.equal(last().status,'unavailable');
  assert.equal(host.band.running,false);
  assert.equal(host.band.events.size,0);
  const before = reports.length;
  advance(8000);
  assert.equal(reports.length,before);
});
