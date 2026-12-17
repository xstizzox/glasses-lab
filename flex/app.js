import { moves, routines, newBreak, nextStep, confirmStretch, cueFor, STEP_MS, clock, dayKey, weekKeys, recentDays, record } from './routine.js';
import { requestMotion, watchMotion } from './motion.js';
import { assess, createTracker, targetFor } from './tracker.js';
import { mountGauge } from './gauge.js';
import { illustration } from './art.js';

const root = document.querySelector('#app');
const $ = id => document.getElementById(id);
const symbols = {
  back: 'M15 5l-7 7 7 7', forward:'M9 5l7 7-7 7',
  play:'M6 3.8 20 12 6 20.2Z', pause:'M7.5 5v14m9-14v14',
  next:'M5 5l10 7-10 7ZM19 5v14', end:'M5 5l14 14M19 5 5 19',
  chart:'M5 20v-6m7 6V4m7 16V9', sound:'M3 9h4l5-4v14l-5-4H3ZM16 8q4 4 0 8m3-11q7 7 0 14',
  mute:'M3 9h4l5-4v14l-5-4H3ZM16 9l6 6m0-6-6 6',
  timer:'M20 14a8 8 0 1 1-16 0 8 8 0 0 1 16 0ZM10 2h4M12 14l3-4',
  motion:'M1 12h5l4-9 4 18 4-9h5', check:'M3 13l6 6L21 5',
  alert:'M12 3 22 21H2ZM12 10v4m0 3v.1',
  again:'M4 10a8 8 0 1 1 2 8M3 4v7h7', home:'M3 11l9-8 9 8v10h-6v-7H9v7H3Z',
};
function icon(key) {
  return `<svg class="icon ${key}" aria-hidden="true" viewBox="0 0 24 24"><path d="${symbols[key]}"/></svg>`;
}
const brand = `<span class="brand"><svg aria-hidden="true" viewBox="0 0 44 38"><path fill="currentColor" d="M0 33 8 17H16L8 33ZM12 33 27 3H35L20 33ZM24 33 35 11H43L32 33Z"/></svg>Flex</span>`;
const btn = (id, label, cls='', aria='') =>
  `<button id="${id}" class="${cls}"${aria ? ' aria-label="'+aria+'"' : ''}>${label}</button>`;
const backBtn = btn('back',icon('back'),'round','Back');
const header = title => `<header>${backBtn}<h1>${title}</h1></header>`;
const plural = n => n === 1 ? 'break' : 'breaks';

let screen, index = 0, session, phaseTimer, detach, epoch = 0;
let lastFocus, audio, log = {}, sound = false, writable = true;
const key = 'flex.week.v1', soundKey = 'flex.sound';
try {
  log = recentDays(JSON.parse(localStorage.getItem(key)),new Date());
  sound = localStorage.getItem(soundKey) === 'on';
} catch { writable = false; }

function save() {
  try {
    localStorage.setItem(key,JSON.stringify(log));
    localStorage.setItem(soundKey,sound ? 'on' : 'off');
    writable = true;
  } catch { writable = false; }
}

// A short, quiet tone marks a change of cue. Silence is the default.
function tone(hz=560) {
  if (!sound || document.hidden) return;
  try {
    audio ??= new AudioContext();
    if (audio.state === 'suspended') audio.resume().catch(()=>{});
    const note = audio.createOscillator(), gain = audio.createGain(), now = audio.currentTime;
    note.frequency.value = hz;
    gain.gain.setValueAtTime(0,now);
    gain.gain.linearRampToValueAtTime(.065,now+.012);
    gain.gain.exponentialRampToValueAtTime(.0001,now+.21);
    note.connect(gain).connect(audio.destination);
    note.start(now); note.stop(now+.23);
  } catch { /* The cues are also visible. */ }
}

function stop() {
  ++epoch;
  clearInterval(phaseTimer);
  detach?.();
  detach = null;
}
function draw(page, html, focus) {
  screen = page;
  root.className = page;
  root.innerHTML = html;
  $(focus).focus({preventScroll:true});
  lastFocus = $(focus);
}

function home(focus='start') {
  stop();
  session = null;
  const r = routines[index], today = log[dayKey(new Date())]?.seconds || 0;
  draw('home',`
    <header>${brand}
      ${btn('sound',icon(sound?'sound':'mute'),'round',sound?'Mute cues':'Enable sound cues')}
      ${btn('today',icon('chart') + clock(today)+' today','today','Today and this week')}
    </header>
    <div class="slider">
      ${btn('prev',icon('back'),'round','Previous routine')}
      <div class="art">${illustration(index ? r.steps[0] : 'desk',1)}</div>
      ${btn('next',icon('forward'),'round','Next routine')}
    </div>
    <div class="details" aria-live="polite" aria-label="Routine ${index+1} of ${routines.length}">
      <h1>${r.title}</h1><p>${r.hint}</p>
      <div class="dots" aria-hidden="true">${routines.map((_,n)=>'<i class="'+(n===index?'on':'')+'"></i>').join('')}</div>
    </div>
    ${btn('start',icon('play')+'Start <span class="divider"></span>'+(index?'20 sec':'1 min'),'primary large')}`,focus);
}
function choose(offset,focus) {
  index = (index + offset + routines.length) % routines.length;
  home(focus);
}

function prepare() {
  const {title,steps} = routines[index];
  const hands = steps[0] === 'hands';
  draw('prepare',`${header(title)}
    <div class="message">
      <h2>Stay seated</h2>
      <p>Move gently within a comfortable range. Stop if you feel pain or dizziness.</p>
    </div>
    <div class="notice">${icon(hands ? 'timer' : 'motion')}<p>${hands
      ? 'Follow the timer. Pinch Log as you relax to confirm each stretch. Fingers are not tracked.'
      : 'Keep the white marker in green. Yellow means adjust. Red means off target. Readings stay on this device.'}</p></div>
    <div class="actions">
      ${hands?'':btn('track',icon('motion')+'Use motion','primary')}
      ${btn('timed',icon('timer')+(hands?'Begin · 20 sec':'Timer only'),hands?'primary':'')}
    </div>`,hands?'timed':'track');
}

async function begin(motion) {
  stop();
  const ticket = epoch;
  tone(480);
  if (motion) {
    draw('request',`<div class="message"><h2>Motion access</h2>
      <p>Allow access for live tracking, or start with timed cues.</p></div>
      <div class="actions">${btn('timed','Timer only','primary')}${btn('back','Back')}</div>`,'timed');
    const allowed = await requestMotion();
    if (ticket !== epoch || screen !== 'request') return;
    if (!allowed) {
      draw('request',`<div class="message"><h2>Motion unavailable</h2>
        <p>You can still follow every cue with the timer.</p></div>
        <div class="actions">${btn('timed','Timer only','primary')}${btn('track','Retry')}${btn('back','Back')}</div>`,'timed');
      return;
    }
  }
  session = newBreak(routines[index],motion);
  if (document.hidden) pause();
  else play();
}

function play() {
  stop();
  const s = session, kind = s.steps[s.index], tracking = s.tracking && kind !== 'hands';
  const ticket = epoch, baseCount = s.returns[kind] || 0;
  let reading = {status:tracking?'settling':'timed'};
  draw('exercise',`
    <header><span class="ordinal">${s.index+1}/${s.steps.length}</span>
      <h1>${moves[kind].title}</h1><strong id="clock"></strong></header>
    <div class="rail" aria-hidden="true">${s.steps.map(()=>'<i></i>').join('')}</div>
    <div id="guide" class="art"></div>
    <div class="details" aria-live="polite"><h2 id="cue"></h2><p id="hint"></p></div>
    <div id="signal"></div>
    <div class="actions">${kind==='hands'?btn('log','Log'):''}${btn('pause',icon('pause')+'Pause')}${btn('skip',icon('next')+'Skip')}${btn('end',icon('end')+'Stop')}</div>`,kind==='hands'?'log':'pause');
  const bars = [...root.querySelectorAll('.rail i')];
  for (let i=0;i<s.index;i++) bars[i].style.setProperty('--progress',1);
  let cue = cueFor(kind,0);
  if (tracking) {
    const tracker = createTracker(kind);
    detach = watchMotion(kind, sample=>{
      if (epoch !== ticket) return;
      reading = sample;
      if (sample.status !== 'ready') return;
      s.tracked[kind] = true;
      const {count} = tracker.update(cue,sample);
      if (baseCount + count > s.returns[kind]) tone(800);
      s.returns[kind] = baseCount + count;
    });
  }

  let previous = performance.now(), oldCue, oldPose, oldStatus, paintGauge;
  // On resume the previous sensor reference is gone. Give the wearer a
  // moment to face forward or return the band to neutral before continuing.
  const resuming = tracking && s.ms > 0;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  function tick() {
    if (epoch !== ticket) return;
    const now = performance.now(), elapsed = now - previous;
    previous = now;
    if (document.hidden || elapsed > 1800) return pause();
    const settling = reading.status === 'settling';
    // Never ask the wearer to turn while we are still measuring their zero.
    if (!settling) s.ms += elapsed;
    else if (!resuming) s.ms = Math.min(s.ms + elapsed, moves[kind].cues[1][0]*1000-1);
    if (s.ms >= STEP_MS) return advance(false);
    cue = cueFor(kind,settling ? 0 : s.ms);
    const live = reading.status === 'ready';
    if (cue.i !== oldCue || live !== Boolean(paintGauge)) {
      if (oldCue !== undefined && cue.i !== oldCue) tone(cue.i % 2 ? 600 : 440);
      const target = live && targetFor(kind,cue);
      $('cue').textContent = live ? target.title : cue.title;
      $('hint').textContent = live ? target.label : cue.hint;
      root.classList.toggle('live',live);
      paintGauge = live && mountGauge($('guide'),kind,target);
      oldPose = undefined;
      oldCue = cue.i;
    }
    if (live) {
      const result = assess(kind,cue,reading);
      paintGauge(result);
      const count = s.returns[kind];
      const status = result.level + result.message + count;
      if (oldStatus !== status) {
        const symbol = {green:'check',yellow:'motion',red:'alert'}[result.level];
        $('signal').innerHTML = '<strong class="'+result.level+'">'+icon(symbol)+result.message+
          '</strong><span>'+count+(count===1?' return':' returns')+'</span>';
        oldStatus = status;
      }
    } else {
      const pose = still ? cue.target : Math.round(cue.pose*50)/50;
      if (pose !== oldPose) {
        $('guide').innerHTML = illustration(kind,pose);
        oldPose = pose;
      }
    }
    bars[s.index].style.setProperty('--progress',s.ms / STEP_MS);
    const remain = clock(Math.ceil((STEP_MS - s.ms)/1000));
    if ($('clock').textContent !== remain) $('clock').textContent = remain;
    if (live) return;
    let status = {
      timed: 'Timed cues', settling: 'Hold still · Finding centre…', unavailable: 'No signal · Timed cues',
    }[reading.status];
    if (kind === 'hands') {
      const logged = s.confirmations.has(cue.i);
      const canLog = !logged && (cue.i === 2 || cue.i === 4);
      status = 'Timed · '+s.confirmations.size+' confirmed';
      const logLabel = logged ? icon('check') : canLog ? 'Log' : icon('timer')+'Log';
      const description = logged ? 'Stretch logged' : canLog ? 'Log' : 'Log during relaxation';
      if ($('log').getAttribute('aria-label') !== description) {
        $('log').innerHTML = logLabel;
        $('log').setAttribute('aria-label',description);
        $('log').setAttribute('aria-disabled',String(!canLog));
        $('log').classList.toggle('primary',canLog);
        if (logged) $('hint').textContent = 'Stretch logged. Rest your fingers.';
      }
    }
    if (status !== oldStatus) {
      $('signal').innerHTML = icon(settling ? 'motion' : 'timer') + status;
      oldStatus = status;
    }
  }
  phaseTimer = setInterval(tick,tracking ? 40 : 80);
  tick();
}

function advance(skip) {
  const s = session;
  stop();
  nextStep(s,skip);
  if (s.index < s.steps.length) {
    tone(740);
    play();
  } else {
    if (s.completed) {
      log = record(log,s,new Date());
      save();
      tone(835);
    }
    const full = s.completed === s.steps.length;
    const counts = Object.keys(s.tracked).map(k=>{
      const total = moves[k].cues.filter(c=>c[3]).length;
      return (k==='head'?'Head':'Wrist')+' '+s.returns[k]+'/'+total;
    });
    const confirmed = s.confirmations.size;
    draw('done',`<div class="art">${illustration('done')}</div>
      <div class="details">
        <h1>${full?(counts.length?'Break summary':'Break complete'):s.completed?'Short break':'Break skipped'}</h1>
        <p>${clock(s.completed*STEP_MS/1000)} guided · ${s.completed} of ${s.steps.length} steps</p>
        ${counts.length ? '<p class="feedback">Matched · '+counts.join(' · ')+'</p>' : ''}
        ${confirmed ? '<p class="feedback">'+confirmed+' hand stretch'+(confirmed===1?'':'es')+' confirmed</p>' : ''}
        ${!counts.length && !confirmed || !writable ? '<p class="feedback">'+(s.completed ? (writable?'Added to today':'This visit only') : 'No time added')+'</p>' : ''}
      </div>
      <div class="actions">${btn('back',icon('home')+'Home','primary')}${btn('again',icon('again')+'Again')}</div>`,'back');
  }
}
function pause() {
  stop();
  const s = session;
  const kind = s.steps[s.index];
  draw('paused',`<div class="message">
    <p>${moves[kind].title}</p>
    <h1>Paused</h1>
    <p>${clock(Math.ceil((STEP_MS-s.ms)/1000))} left in this step</p>
    ${s.tracking && kind!=='hands' ? '<p>'+(kind==='head'?'Face forward':'Start thumb up')+' and resume to reset the centre.</p>' : ''}</div>
    ${btn('resume',icon('play')+'Resume','primary large')}
    <div class="actions">${btn('skip','Skip step')}${btn('end','End break')}</div>`,'resume');
}

function historyPage(focus='back') {
  const now = new Date();
  const week = weekKeys(now).map(key=>log[key] || {breaks:0,seconds:0});
  const total = field => week.reduce((n,day)=>n+day[field],0);
  const max = Math.max(60,...week.map(d=>d.seconds));
  const names = ['Su','Mo','Tu','We','Th','Fr','Sa'];
  const today = week[6];
  draw('stats',`${header('This week')}
    <div class="details"><h2>${clock(today.seconds)} today</h2>
      <p>${total('breaks')} ${plural(total('breaks'))} · ${clock(total('seconds'))} in 7 days</p></div>
    <div class="chart">${week.map((d,i)=>`<div ${i===6?'class="current"':''} aria-label="${weekKeys(now)[i]} · ${clock(d.seconds)}">
        <div><i style="height:${d.seconds*100/max}%"></i></div>${names[(now.getDay()+1+i)%7]}</div>`).join('')}</div>
    <p class="note">${writable?'Only time and break totals stay on this device.':'Storage unavailable · This visit only'}</p>
    ${btn('clear','Clear history')}` ,focus);
}
function confirmClear() {
  draw('clear',`<div class="message"><h2>Clear history?</h2>
    <p>This clears your Flex times and break counts on this device.</p></div>
    <div class="actions">${btn('cancel','Cancel','primary')}${btn('confirm','Clear history')}</div>`,'cancel');
}

// One history entry for the current break or history view. System Back pauses
// an active exercise. A second Back on the paused screen ends it.
let leaving = false;
if (history.state?.flex) history.replaceState(null,'');
function openSubpage(page) {
  history.pushState({flex:true},'');
  page();
}
function leave() {
  if (!history.state?.flex) return home();
  if (leaving) return;
  stop();
  leaving = true;
  history.back();
}
addEventListener('popstate',()=>{
  const intended = leaving;
  leaving = false;
  if (history.state?.flex) {
    // Forward navigation must never resurrect a running session.
    if (screen === 'home') prepare();
    return;
  }
  if (!intended && screen === 'exercise') return openSubpage(pause);
  if (!intended && screen === 'clear') return openSubpage(()=>historyPage('clear'));
  home(screen==='stats' ? 'today' : 'start');
});

const actions = {
  start:()=>openSubpage(prepare), today:()=>openSubpage(historyPage),
  prev:()=>choose(-1,'prev'), next:()=>choose(1,'next'),
  sound:()=>{sound=!sound; save(); tone(); home('sound');},
  track:()=>begin(true), timed:()=>begin(false), pause, resume:play,
  log:()=>{if (confirmStretch(session)) tone(745);},
  skip:()=>advance(true), end:leave, back:leave, again:prepare,
  clear:confirmClear, cancel:()=>historyPage('clear'),
  confirm:()=>{log={};save();historyPage();},
};
root.addEventListener('click',event=>{
  const button = event.target.closest('button');
  if (button && !leaving) actions[button.id]?.();
});
root.addEventListener('focusin',event=>{ if(event.target.matches('button')) lastFocus=event.target; });

// Own the arrow once, including at the edges. A pinch is a normal button
// activation. Never synthesize a click in addition to the browser's Enter.
document.addEventListener('keydown',e=>{
  if (e.altKey || e.ctrlKey || e.metaKey || e.isComposing || leaving) return;
  if (e.key==='Escape' && screen!=='home') {
    e.preventDefault();
    if (screen==='exercise') pause();
    else if (screen==='clear') historyPage('clear');
    else leave();
    return;
  }
  if (e.key==='Enter' && e.repeat) e.preventDefault();
  if (!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)) return;
  const current = e.target.closest('button') || lastFocus;
  if (!root.contains(current)) return;
  e.preventDefault();
  const horizontal = e.key==='ArrowRight' || e.key==='ArrowLeft';
  const step = ['ArrowLeft','ArrowUp'].includes(e.key)?-1:1;
  if (horizontal && current.id==='start') return choose(step,'start');
  const centre = b=>{
    const rect=b.getBoundingClientRect();
    return {b, x:rect.x+rect.width/2, y:rect.y+rect.height/2};
  };
  const {x,y}=centre(current);
  const buttons = [...root.querySelectorAll('button:enabled')].map(centre);
  const rows = [];
  for (const point of buttons) {
    let row = rows.find(row=>Math.abs(row[0].y-point.y)<4);
    if (!row) rows.push(row=[]);
    row.push(point);
  }
  const i = rows.findIndex(row=>Math.abs(row[0].y-y)<4);
  const wrap = (a,pos)=>a[(pos+step+a.length)%a.length];
  const nearest = (a,b)=>Math.abs(a.x-x)<=Math.abs(b.x-x)?a:b;
  const row=rows[i];
  const target = rows.length===1 || (horizontal && row.length>1)
    ? wrap(row,row.findIndex(p=>p.b===current)) : wrap(rows,i).reduce(nearest);
  target.b.focus({preventScroll:true});
});
function hide() {
  if (screen==='exercise') pause();
  if (audio) { audio.close().catch(()=>{}); audio = null; }
}
function restoreFocus() {
  if (!root.contains(document.activeElement) && root.contains(lastFocus)) lastFocus.focus({preventScroll:true});
}
document.addEventListener('visibilitychange',()=>document.hidden?hide():restoreFocus());
addEventListener('focus',restoreFocus);
addEventListener('pagehide',hide);
home();
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js').catch(()=>{});
}
