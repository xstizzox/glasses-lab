// Observe real Web Audio nodes without changing their timing or routing.
// The starting pitch identifies each cue even when its envelope is very short.
function observeSound() {
  const firstPitch = new WeakMap();
  const log = window.soundLog = {contexts:0, tones:[]};
  window.AudioContext = class extends AudioContext {
    constructor(...args) {
      super(...args);
      log.contexts++;
    }
  };
  const set = AudioParam.prototype.setValueAtTime;
  AudioParam.prototype.setValueAtTime = function(value, time) {
    if (!firstPitch.has(this)) firstPitch.set(this,value);
    return set.call(this,value,time);
  };
  const start = OscillatorNode.prototype.start;
  OscillatorNode.prototype.start = function(...args) {
    start.apply(this,args);
    log.tones.push(firstPitch.get(this.frequency) ?? this.frequency.value);
  };
}

export async function checkSound(browser, url, check) {
  const context = await browser.createBrowserContext();
  try {
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.setViewport({width:600,height:600});
    await page.evaluateOnNewDocument(observeSound);
    await page.goto(url);
    const sound = '[data-action="sound"]';
    const key = name => page.keyboard.press(name);
    const pressed = () => page.$eval(sound, el => el.getAttribute('aria-pressed'));
    // Let both native movement and the next-frame fallback finish before counting.
    const tones = () => page.evaluate(() => new Promise(resolve =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve(window.soundLog.tones.splice(0))))));

    await page.click('#more');
    await key('ArrowRight');
    check('26 sound defaults off without opening an audio context', await pressed() === 'false' &&
      await page.evaluate(() => window.soundLog.contexts === 0) && !(await tones()).length);
    await page.focus(sound);
    await key('Enter');
    check('26 enabling sound gives a single preview', await pressed() === 'true' && (await tones()).length === 1);
    await page.focus('[data-action="deals"]');
    check('26 programmatic focus changes are silent', !(await tones()).length);
    await key('ArrowRight');
    const panel = await tones();

    await page.reload();
    check('26 restoring the keypad is silent', !(await tones()).length);
    await key('ArrowLeft'); // 5 → 4
    const regular = await tones();
    await key('ArrowLeft'); // 4 → minus
    const wrap = await tones();
    const tick = regular[0];
    check('26 one tick per panel, keypad and wrap swipe', tick > 0 &&
      [panel,regular,wrap].every(list => list.length === 1 && list[0] === tick) &&
      await page.evaluate(() => document.activeElement.dataset.key === '-'), JSON.stringify({panel,regular,wrap}));

    await key('ArrowRight'); // minus → 4
    await key('Enter');
    const select = await tones();
    await page.click('[data-key="+"]');
    await page.click('[data-key="1"]');
    const clicks = await tones();
    await page.focus('[data-key="="]');
    await key('Enter');
    const result = await tones();
    const click = select[1];
    check('26 swipes, pinches and results each play one distinct cue',
      select.length === 2 && select[0] === tick && click > 0 &&
      clicks.length === 2 && clicks.every(tone => tone === click) &&
      result.length === 1 && result[0] > 0 && new Set([tick,click,result[0]]).size === 3 &&
      await page.$eval('#answer', el => el.textContent) === '5', JSON.stringify({select,clicks,result}));

    await page.click('#more');
    check('26 sound stays enabled after reload, opening a panel adds no extra tick',
      await pressed() === 'true' && (await tones()).length === 1);
    await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide')));
    const before = await page.evaluate(() => window.soundLog.contexts);
    await key('ArrowRight');
    const resumed = await tones();
    check('26 a gesture after hiding reopens audio and plays just one tick',
      await page.evaluate(() => window.soundLog.contexts) === before + 1 &&
      resumed.length === 1 && resumed[0] === tick);
    await page.click(sound);
    await key('ArrowLeft');
    await key('Escape');
    await page.waitForSelector('#home',{visible:true,timeout:3000});
    await key('Enter');
    check('26 switching off immediately silences swipes and pinches', await pressed() === 'false' && !(await tones()).length);
    await page.reload();
    await page.click('#more');
    check('26 mute survives reload', await pressed() === 'false' && !(await tones()).length);

    await page.evaluateOnNewDocument(() => { window.AudioContext = window.webkitAudioContext = undefined; });
    await page.reload();
    await page.click('#more');
    await page.click(sound);
    check('26 missing Web Audio leaves sound off', await pressed() === 'false' && !(await tones()).length);
    await key('Escape');
    await page.waitForSelector('#home',{visible:true,timeout:3000});
    await page.click('[data-key="7"]');
    check('26 no Web Audio still allows keypad input without errors',
      await page.$eval('#answer', el => el.textContent) === '7' && !errors.length, errors.join(' | '));
  } finally { await context.close(); }
}
