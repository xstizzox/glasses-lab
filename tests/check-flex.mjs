// Run node preview-flex.mjs first. Test the same ES modules, with a controlled
// clock and synthetic orientation samples rather than a real hardware stream.
import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';

const browser=await puppeteer.launch({
  executablePath:process.env.CHROME_PATH || (process.platform==='win32'
    ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : '/usr/bin/google-chrome'),
  args:['--enable-spatial-navigation'],
});
try {
  const page=await browser.newPage();
  const errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  page.setDefaultTimeout(3500);
  await page.evaluateOnNewDocument(()=>{
    const timers=new Map();
    let time=0, id=0;
    performance.now=()=>time;
    window.setInterval=(callback,ms)=>{
      timers.set(++id,{callback,ms,next:time+ms});
      return id;
    };
    window.clearInterval=key=>timers.delete(key);
    window.testDevice = {requests:0,allowed:true, hidden:false, started:0,stopped:0};
    const device = window.testDevice;
    Object.defineProperty(document,'hidden',{get:()=>device.hidden});
    window.DeviceOrientationEvent=class {
      static async requestPermission(){
        device.requests++;
        return device.allowed?'granted':'denied';
      }
    };
    window.RelativeOrientationSensor=class extends EventTarget {
      static __imuQuatWrapped=true;
      start(){device.started++;device.band=this;}
      stop(){device.stopped++;device.band=null;}
    };
    device.advance=(ms,angle,tilt=0)=>{
      for(let elapsed=0;elapsed<ms;elapsed+=20){
        time+=20;
        if (typeof angle==='number') {
          if(device.band) {
            const half=angle*Math.PI/360, swing=tilt*Math.PI/360;
            const a=Math.cos(half), b=Math.sin(half), c=Math.cos(swing), d=Math.sin(swing);
            device.band.timestamp=time;
            device.band.quaternion=[a*c,a*d,b*c,b*d];
            device.band.dispatchEvent(new Event('reading'));
          } else {
            const ev=new Event('deviceorientation');
            Object.defineProperty(ev,'timeStamp',{value:time});
            window.dispatchEvent(Object.assign(ev,{absolute:false,alpha:(angle+360)%360,beta:0,gamma:tilt}));
          }
        }
        for(const timer of timers.values()) if(time>=timer.next) {
          timer.next+=timer.ms;
          timer.callback();
        }
      }
    };
  });

  await page.setViewport({width:600,height:600});
  await page.goto(new URL('../dist/Flex.html',import.meta.url).href);
  const wait=id=>page.waitForSelector('#'+id,{visible:true});
  const press=key=>page.keyboard.press(key);
  const choose=async id=>{await wait(id);await page.click('#'+id);};
  const text=id=>page.$eval('#'+id,e=>e.textContent);
  const active=()=>page.evaluate(()=>document.activeElement.id);
  const advance=(ms,angle,tilt)=>page.evaluate((...args)=>window.testDevice.advance(...args),ms,angle,tilt);
  const feedback=async(level,label)=>{
    const current=await page.$eval('#signal strong',e=>[e.className,e.textContent]);
    assert.deepEqual(current,[level,label]);
  };
  const field=name=>page.evaluate(n=>window.testDevice[n],name);
  const state=()=>page.$eval('#app',el=>el.className);
  const fit=async()=>{
    const overflow=await page.evaluate(()=>[...document.querySelectorAll('button,h1,h2,p,#app,.chart,.details,#signal,.incline,.live #guide')].filter(el=>{
      const r=el.getBoundingClientRect();
      return r.x<0||r.right>innerWidth+.5||r.top<0||r.bottom>innerHeight+.5||
        el.scrollWidth-el.clientWidth>2 || (el.scrollHeight-el.clientHeight>2 && getComputedStyle(el).overflowY!=='visible');
    }).map(el=>[el.id||el.className||el.tagName,el.scrollWidth-el.clientWidth,el.scrollHeight-el.clientHeight]));
    assert.deepEqual(overflow,[],await state()+': '+JSON.stringify(overflow));
    const collisions = await page.evaluate(()=>{
      const boxes=[...document.querySelectorAll('button,h1,h2,p,#signal,.incline,.dial')].map(e=>e.getBoundingClientRect());
      return boxes.some((r,i)=>boxes.slice(i+1).some(s=>s.top<r.bottom-1&&s.bottom>r.top+1&&s.left<r.right-1&&s.right>r.left+1));
    });
    assert.equal(collisions,false,await state()+' has overlapping text or buttons');
  };
  const nav=async(key,id)=>{await press(key);await wait(id);assert.equal(await active(),id);};
  await wait('start');await fit();
  for(const name of ['Head turns','Wrist rolls','Hand stretch','Desk reset']){
    await nav('ArrowRight','start');
    assert.equal(await page.$eval('h1',e=>e.textContent),name);
    await fit();
  }
  await nav('ArrowUp','prev');await nav('ArrowRight','next');await nav('ArrowDown','start');
  await nav('Enter','track');await fit();
  await nav('ArrowRight','timed');await nav('Enter','pause');await fit();
  await advance(3200);assert.equal(await text('cue'),'Turn left slowly');
  await nav('ArrowLeft','end');await nav('ArrowRight','pause');
  await nav('Enter','resume');await advance(5500);await fit();
  await nav('Enter','pause');assert.equal(await text('clock'),'0:17');
  await page.goBack();await wait('resume');
  await page.goBack();await wait('start');
  assert.match(await text('today'),/0:00/);
  assert.equal(await field('requests'),0);
  console.log('PASS Swipe, pinch, Back, pause, abort and timer-only mode.');

  await choose('start');await choose('track');await wait('pause');
  await advance(2000,0);await feedback('green','Centred');await fit();
  await advance(1200,0);assert.equal(await text('cue'),'Turn left slowly');
  await advance(400,-16);await feedback('red','Wrong way');
  assert.equal(await text('angle'),'16°');assert.equal(await text('direction'),'RIGHT');
  assert.match(await page.$eval('#needle',el=>el.getAttribute('transform')),/^rotate\([1-9]/);
  await advance(400,0);await advance(400,7);await feedback('yellow','Go left');
  await advance(400,17,13);await feedback('red','Level your head');
  assert.equal(await text('incline-value'),'13°');
  await advance(400,17,7);await feedback('yellow','Level your head');
  await advance(1400,17,3);await feedback('green','On target');
  assert.equal(await text('direction'),'LEFT');
  assert.match(await page.$eval('#needle',el=>el.getAttribute('transform')),/^rotate\(-/);
  await advance(800,17,3);await feedback('yellow','Ease right');
  await advance(2600,0);await feedback('green','Centred');
  assert.match(await text('signal'),/1 return$/);
  const remaining=await text('clock');
  await choose('pause');await choose('resume');await advance(600,0);
  assert.equal(await text('cue'),'Face forward');
  assert.equal(await text('clock'),remaining);
  await advance(280,0);
  await advance(2100,-21);await advance(7000,0);
  assert.match(await text('signal'),/2 returns/);await fit();
  await advance(900,0);assert.equal(await field('started'),1);
  await advance(3200,0);await advance(600,29,18);await feedback('red','Steady your arm');
  await advance(2600,29);await feedback('green','On target');await fit();
  await advance(3000,0);
  assert.match(await text('signal'),/1 return$/);
  await advance(10600,0);
  assert.equal(await field('stopped'),1);
  assert.equal(await active(),'log');
  await press('Enter');await advance(8000);
  assert.equal(await text('signal'),'Timed · 0 confirmed');
  await press('Enter');await press('Enter');await advance(400);
  assert.equal(await text('signal'),'Timed · 1 confirmed');await fit();
  await advance(8000);await press('Enter');await advance(400);
  assert.equal(await text('signal'),'Timed · 2 confirmed');await fit();
  await advance(3200);
  assert.equal(await state(),'done');await fit();
  assert.match(await page.$eval('.details',el=>el.textContent),/Matched · Head 2\/2.*Wrist 1\/2.*2 hand stretches confirmed/s);
  await choose('back');await wait('start');assert.match(await text('today'),/1:00/);
  await choose('today');await fit();
  await choose('clear');await fit();await choose('cancel');await choose('back');await wait('start');
  assert.equal(await field('requests'),1);
  console.log('PASS Guided minute, head and wrist returns, band cleanup, history.');

  await page.evaluate(()=>{window.testDevice.allowed=false;});
  await choose('start');await choose('track');await wait('track');
  assert.equal(await state(),'request');
  await fit();await choose('timed');await choose('skip');await choose('skip');
  await advance(20000);await choose('back');await wait('start');
  assert.match(await text('today'),/1:20/);
  await page.reload();await wait('start');
  assert.match(await text('today'),/1:20/);
  await choose('today');await choose('clear');await choose('confirm');await choose('back');await wait('start');
  assert.match(await text('today'),/0:00/);
  console.log('PASS Permission denial, skip accounting, persisted totals and reset.');
  await choose('start');await choose('track');await advance(6600);
  assert.match(await text('signal'),/No signal/);
  await choose('skip');assert.equal(await field('started'),1);
  await page.evaluate(()=>{window.testDevice.hidden=true;document.dispatchEvent(new Event('visibilitychange'));});
  assert.equal(await state(),'paused');assert.equal(await field('stopped'),1);
  await page.evaluate(()=>{window.testDevice.hidden=false;document.dispatchEvent(new Event('visibilitychange'));});
  await choose('end');await wait('start');
  for(const size of [360,480,600]){
    await page.setViewport({width:size,height:size});await fit();
    await choose('start');await choose('track');await advance(3200,0);
    await advance(3600,-17);await feedback('red','Wrong way');await fit();
    await advance(3600,0);assert.match(await text('signal'),/0 returns/);
    await advance(800,0);await advance(4200,-17,13);await feedback('red','Level your head');await fit();
    await advance(1600,0);assert.match(await text('signal'),/0 returns/);
    await advance(500);assert.match(await text('signal'),/No signal/);
    assert.equal(await page.$('#needle'),null);
    await choose('end');await wait('start');
    await press('ArrowLeft');await choose('start');await wait('timed');await fit();
    assert.equal(await page.$('#track'),null);
    await choose('timed');await advance(4300);await fit();
    await choose('end');await wait('start');await press('ArrowRight');
  }
  assert.deepEqual(errors,[]);
  console.log('PASS Live angle, wrong way, tilt, forearm swing and cue-specific scoring.');
  console.log('PASS Stale sensor fallback, hidden-page pause and 360–600px layouts.');
} finally { await browser.close(); }
