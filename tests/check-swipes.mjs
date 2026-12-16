import { regions } from '../calculator/currencies.js';

// No pointer clicks. Exercise the same keys the display receives, including
// the case where a history change resets focus to the document or Back.
export async function checkSwipes(browser, url, check) {
  const context = await browser.createBrowserContext();
  try {
    const page = await context.newPage();
    await page.setViewport({width:600,height:600});
    await page.setRequestInterception(true);
    page.on('request', req => req.url().startsWith('https://api.frankfurter.dev/')
      ? req.respond({status:200, headers:{'Access-Control-Allow-Origin':'*'}, body:'[]'})
      : req.continue());
    await page.goto(url);
    const id = () => page.evaluate(() => {
      const el = document.activeElement;
      return el.dataset.action ?? el.dataset.key ?? el.id;
    });
    const key = name => page.keyboard.press(name);
    async function press(...names) {
      for (const name of names) await key(name);
    }
    const wait = action => page.waitForFunction(a => document.activeElement.dataset.action === a,
      {timeout:3000}, action);
    const frames = () => page.evaluate(() => new Promise(resolve =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));

    const grid = [
      ['units','fx','science','more'], ['clear','back','%','/'], ['7','8','9','*'],
      ['4','5','6','-'], ['1','2','3','+'], ['pencil','0','.','='],
    ];
    const failures = [];
    // Starting at 5, visit every key. Each pair of swipes must return to origin.
    for (let i=0; i<6; i++) {
      const row = (i+3)%6;
      for (let j=0; j<4; j++) {
        const col = (j+1)%4;
        for (const [direction,expect] of [
          ['Right',grid[row][(col+1)%4]],['Left',grid[row][col]],
          ['Up',grid[(row+5)%6][col]],['Down',grid[row][col]],
        ]) {
          await key('Arrow' + direction);
          const got = await id();
          if (got !== expect) failures.push({row,col,direction,expect,got});
        }
        await key('ArrowRight');
      }
      await key('ArrowDown');
    }
    check('23 all 24 keypad controls move one step, including row and column wraps', !failures.length,
      JSON.stringify(failures.slice(0,4)));
    // A horizontal loop must visit each enabled button, even with missing cells.
    async function loop(name) {
      const controls = await page.$$eval('#sheet button:enabled', els => els.map(el=>el.dataset.action));
      const first = await id();
      const mismatches = [];
      for (const [keyName,delta] of [['ArrowRight',1],['ArrowLeft',-1]]) {
        let start = controls.indexOf(first);
        for (let i=0; i<controls.length; i++) {
          await key(keyName);
          start = (start+delta+controls.length)%controls.length;
          const got = await id();
          if (got !== controls[start]) mismatches.push([controls[start],got]);
        }
      }
      check('24 horizontal swipes traverse ' + name, controls.length > 1 && !mismatches.length,
        JSON.stringify(mismatches.slice(0,4)));
    }
    async function backToHome(shortcut) {
      await key('Escape');
      await page.waitForSelector('#home',{visible:true,timeout:3000});
      await frames();
      const got = await id();
      check('25 Back restores the ' + shortcut + ' shortcut', got === shortcut, got);
    }

    // From 5, go straight to Scientific, then return to its home shortcut.
    await press('ArrowUp','ArrowUp','ArrowUp','ArrowRight','Enter');
    await wait('math-sqrt');
    await loop('Scientific');
    await backToHome('science');

    // Deals now lives under More. Returning must land on Deals, so one
    // right swipe reaches Favourites without visiting the keypad again.
    await press('ArrowRight','Enter'); await wait('deals');
    await loop('More with disabled memory actions');
    await key('Enter'); await wait('cycle');
    await page.evaluate(() => {
      document.activeElement.blur();
      document.querySelector('#sheet button').focus();
    });
    await frames();
    check('25 Deals keeps its initial focus when history refocuses Back', await id() === 'cycle',await id());
    await page.evaluate(() => {
      document.activeElement.blur();
      document.body.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowDown',bubbles:true,cancelable:true}));
    });
    await frames();
    check('25 a swipe sent to the document moves from Deals to Percent', await id() === 'edit-percent',await id());
    await loop('Deals');
    await key('Enter'); await wait('num-5');
    await loop('percent editor');
    await key('Escape'); await wait('edit-percent');
    await press('ArrowUp','Enter'); await wait('deal-discount');
    await loop('deal list');
    await key('Escape'); await wait('cycle');
    await key('Escape'); await wait('deals');
    await frames();
    check('25 Back from Deals restores Deals in More', await id() === 'deals',await id());
    await press('ArrowRight','Enter'); await wait('favorite-0');
    await loop('Favourites');
    await key('Escape'); await wait('pins'); await backToHome('more');
    await press('ArrowRight','Enter'); await wait('cycle');
    await loop('Units');
    await key('Enter'); await wait('category-temperature');
    await loop('category list including its single last item');
    await key('Escape'); await wait('cycle');
    await press('ArrowDown','ArrowLeft','Enter'); await wait('pick-c');
    await loop('temperature picker');
    await key('Escape'); await wait('from'); await backToHome('units');
    await press('ArrowRight','Enter'); await wait('from');
    await loop('Currency');
    await key('Enter'); await wait('pick-EUR');
    await loop('quick currencies and regions');
    await press('ArrowRight','ArrowRight');
    const label = await page.$eval('#currency-name', el => el.textContent);
    check('25 two swipes from EUR highlight AED and show its name',
      await id() === 'pick-AED' && /dirham/i.test(label), label);
    await key('Enter'); await wait('from');
    const amount = await page.$eval('#sheet .sub', el => el.textContent);
    check('25 selecting AED updates the amount and restores From',
      amount.includes('AED') && await id() === 'from', amount);
    await key('Enter'); await wait('pick-AED');
    for (let i=0; i<18 && await id() !== 'region-europe'; i++) await key('ArrowRight');
    for (const [index, region] of regions.entries()) {
      if (index) await key('ArrowRight');
      await wait('region-' + region.id);
      await key('Enter');
      for (const [i,codes] of region.ranges.entries()) {
        if (i) {
          // From the top-left currency, move up to the two range buttons.
          await press('ArrowUp','ArrowRight','Enter');
        }
        await wait('pick-' + codes[0]);
        await loop(region.title + ' currencies starting at ' + codes[0]);
      }
      await key('Escape'); await wait('region-' + region.id);
    }
    await key('Escape'); await wait('from'); await backToHome('fx');
  } finally { await context.close(); }
}
