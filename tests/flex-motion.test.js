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
  function head(alpha,n=1,beta=0,gamma=0,absolute=false) {
    for (let i=0;i<n;i++) {
      advance(100);
      host.emit('deviceorientation',{alpha,beta,gamma,absolute,timeStamp:Date.now()});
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

function pose(report,degrees,tilt,time=Date.now()) {
  assert.deepEqual(Object.keys(report).sort(),['degrees','status','tilt','time']);
  assert.equal(report.status,'ready');
  assert.equal(report.time,time);
  assert.ok(Math.abs(report.degrees-degrees) < 1e-8, report.degrees+' ≠ '+degrees);
  assert.ok(Math.abs(report.tilt-tilt) < 1e-8, report.tilt+' ≠ '+tilt);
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

test('head waits for stability on all axes and reports every fresh sample, including holds',async t => {
  const {watch,head,last,host,reports} = device(t);
  assert.equal(await requestMotion(),true);
  const stop = watch('head');
  head(235,4); head(210,3); head(210,3,7); head(210,5,7,9);
  assert.deepEqual(reports,[{status:'settling'}]);
  head(210,1,7,9);
  pose(last(),0,0);
  head(222.375,4,7,9);
  assert.equal(reports.length,6);
  for (let i=0;i<4;i++) pose(reports.at(-1-i),-12.375,0,Date.now()-i*100);
  stop(); stop();
  assert.equal(host.events.size,0);
});

test('head maps left and right across north in both directions',async t => {
  const {watch,head,last} = device(t);
  await requestMotion();
  const stop = watch('head');
  head(359,9); pose(last(),0,0);
  head(14); pose(last(),-15,0);
  head(345); pose(last(),14,0);
  stop();
  watch('head');
  head(1,9);
  head(346); pose(last(),15,0);
  head(16); pose(last(),-15,0);
});

test('head tilt includes both lean and nod, independently of a turn',async t => {
  const {watch,head,last} = device(t);
  await requestMotion();
  watch('head');
  head(210,9);
  head(225,1,0,7.625); pose(last(),-15,7.625);
  head(193,1,-9.125,0); pose(last(),17,9.125);
  head(210,1,0,-13); pose(last(),0,13);
  head(210,1,6,8);
  const radians = Math.PI/180;
  const combined = Math.acos(Math.cos(6*radians)*Math.cos(8*radians))/radians;
  assert.ok(Math.abs(last().tilt-combined) < 1e-8);
});

test('near vertical, equivalent yaw and roll readings describe the same head pose',async t => {
  const {watch,head,last} = device(t);
  await requestMotion();
  watch('head');
  head(0,9,90);
  head(15,1,90); pose(last(),-15,0);
  head(0,1,90,15); pose(last(),-15,0);
  head(340,1,90,20); pose(last(),0,0);
  head(15,1,85); pose(last(),-15,5);
});

test('slow turns and held poses never move the calibrated centre',async t => {
  const {watch,head,last} = device(t);
  await requestMotion();
  watch('head');
  head(0,12);
  for (let i=1;i<=140;i++) head(i/10);
  pose(last(),-14,0);
  head(14,30); pose(last(),-14,0);
  for (let i=139;i>=0;i--) head(i/10);
  pose(last(),0,0);
});

test('rejects invalid, stale, future and duplicate timestamps and ignores late deliveries',async t => {
  const {watch,head,last,host,reports} = device(t);
  await requestMotion();
  const stop = watch('head');
  head(0,9);
  const late = host.events.get('deviceorientation');
  const send = timeStamp => late({alpha:12,beta:0,gamma:0,absolute:false,timeStamp});
  for (const time of [null,NaN,Infinity,-5,Date.now()-400,Date.now(),Date.now()+100]) send(time);
  assert.equal(reports.length,2);
  pose(last(),0,0);
  head(6);
  pose(last(),-6,0);
  stop();
  send(Date.now()+1);
  assert.equal(reports.length,3);
});

test('source changes, abrupt frame jumps and delivery gaps never re-zero a turned head',async t => {
  const {watch,head,last,advance,host,reports} = device(t);
  await requestMotion();
  watch('head');
  head(10,9); head(35); pose(last(),-25,0);
  head(35,1,0,0,true);
  assert.deepEqual(last(),{status:'unavailable'});
  watch('head');
  head(10,9); head(125);
  assert.deepEqual(last(),{status:'unavailable'});
  watch('head');
  head(10,9); head(35);
  advance(300);
  assert.deepEqual(last(),{status:'unavailable'});
  const before = reports.length;
  head(35,20);
  assert.equal(before,reports.length);
  assert.equal(host.events.size,0);
});

test('partial or invalid head samples neither calibrate nor keep the live stream active',async t => {
  const {watch,head,last,advance,host,reports} = device(t);
  await requestMotion();
  watch('head');
  const invalid = [
    {alpha:10}, {alpha:10,gamma:2}, {alpha:10,beta:1},
    {alpha:null,beta:0,gamma:0}, {alpha:12,beta:null,gamma:0}, {alpha:12,beta:0,gamma:null},
    {alpha:20,beta:NaN,gamma:0}, {alpha:15,beta:0,gamma:Infinity},
    {alpha:15,beta:181,gamma:0}, {alpha:15,beta:0,gamma:-91}, {alpha:361,beta:0,gamma:0},
  ];
  for (const value of invalid) {
    advance(100);
    host.emit('deviceorientation',{...value,absolute:false,timeStamp:Date.now()});
  }
  assert.deepEqual(reports,[{status:'settling'}]);
  head(10,8);
  assert.deepEqual(last(),{status:'settling'});
  head(10); pose(last(),0,0);
  head(13,2,null); head(11,2,0,null);
  assert.deepEqual(last(),{status:'unavailable'});
  assert.equal(host.events.size,0);
});

test('silent, incomplete and continuously moving head streams time out after six seconds',async t => {
  const {watch,last,advance,host,head} = device(t);
  await requestMotion();
  watch('head');
  advance(5999);
  assert.equal(last().status,'settling');
  advance(1);
  assert.deepEqual(last(),{status:'unavailable'});
  watch('head');
  head(12,60,null);
  assert.deepEqual(last(),{status:'unavailable'});
  watch('head');
  for (let i=0;i<60;i++) head(i*3);
  assert.deepEqual(last(),{status:'unavailable'});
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
  test('band reads '+order+' local roll, separates arm swing and handles q and -q',async t => {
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
    wrist(base,9); pose(last(),0,0);
    wrist(q(s,s,c,c),5); pose(last(),0,30);
    wrist(base,5); pose(last(),0,0);
    wrist(q(-s,s,c,c),2); pose(last(),30,0);
    wrist(q(s,-s,-c,-c),3); pose(last(),30,0);
    wrist(q(s,-s,c,c)); pose(last(),-30,0);
    // Same starting pose with 30° X swing AND -20° local Y twist.
    const b = Math.cos(-Math.PI/18), a = Math.sin(-Math.PI/18);
    wrist(q(s*b-c*a,s*b+c*a,c*b+s*a,c*b-s*a));
    pose(last(),-20,30);
    wrist(base,4); pose(last(),0,0);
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
  wrist([0,0,0,0]);
  wrist([1,0,null,0]);
  wrist([0,0,0,0]);
  assert.deepEqual(last(),{status:'unavailable'});
  assert.equal(host.band.running,false);
  watch('wrist');
  wrist([1,0,0,0],9);
  pose(last(),0,0);
  // Repeat the same timestamp as the last good sample.
  host.band.quaternion = [1,0,0,0];
  for (let i=0;i<3;i++) { advance(100); host.band.emit('reading'); }
  assert.deepEqual(last(),{status:'unavailable'});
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
