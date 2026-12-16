import { getRates } from '../calculator/rates.js';
import { regions } from '../calculator/currencies.js';
import { groups } from '../calculator/units.js';

// Runs in the calculator's normal origin and uses its existing service worker.
export async function checkTools(page, check, shot) {
  const wait = selector => page.waitForSelector(selector,{visible:true,timeout:3000});
  const read = selector => page.$eval(selector, el => el.textContent);
  const title = async name => page.waitForFunction(t => document.querySelector('h1')?.textContent === t, {timeout:3000}, name);
  const action = id => page.click('[data-action="' + id + '"]');
  const home = () => wait('#home');
  const key = name => page.keyboard.press(name);
  const press = async (...keys) => { for (const k of keys) await key(k); };
  const id = () => page.evaluate(() => document.activeElement.dataset.action || document.activeElement.id);
  const clips = [];
  async function layout(name) {
    const bad = await page.evaluate(() => {
      const area = document.querySelector('#app').getBoundingClientRect();
      const items = [...document.querySelectorAll('#sheet button,#sheet p,#sheet h1,#sheet small,#sheet strong,#sheet .note-box,#shortcuts button')];
      return items.filter(el => {
        if (!el.offsetHeight) return false;
        const r = el.getBoundingClientRect();
        return r.left < area.left || r.right > area.right || r.top < area.top || r.bottom > area.bottom ||
          el.scrollWidth > el.clientWidth + 2 || el.scrollHeight > el.clientHeight + 2;
      }).map(el => [el.textContent,el.clientWidth,el.scrollWidth,el.clientHeight,el.scrollHeight]);
    });
    if (bad.length) clips.push([name,bad]);
  }
  await page.reload();
  await press('Delete','1','0','0','ArrowUp','ArrowUp','ArrowUp','ArrowLeft');
  check('16 upward swipes reach Units', await id() === 'units',await id());
  await key('Enter');
  await title('Units');
  await layout('Units');
  check('16 converts 100 Celsius', (await read('.value')) === '212 °F');
  await shot('6-units');
  await press('ArrowRight','Enter');
  check('16 select next category, same input', (await read('.sub')) === '100 km');
  await press('ArrowLeft','ArrowLeft','Enter','ArrowRight');
  await key('Enter');
  await title('Unit types');
  await layout('Unit types');
  await shot('7-types');
  await key('Enter');
  await title('Units');
  await press('ArrowDown','Enter');
  check('16 swap with arrows and Enter', await read('.value') === '≈ 37.78 °C');
  await shot('8-swap');
  await action('pin');
  await action('to');
  await title('Convert to');
  await action('pick-k');
  await title('Units');
  check('16 choose Kelvin', (await read('.value')).endsWith(' K'));
  await key('Escape');
  await home();
  check('16 Esc returns to amount and original shortcut', await id() === 'units' && await read('#answer') === '100');
  await page.click('#units');
  await title('Units');
  for (const g of groups) {
    await action('cycle');
    await action('category-' + g.id);
    await title('Units');
    await layout(g.id);
    await action('from');
    await layout(g.id + ' picker');
    await action('pick-' + g.units[0].id);
    await title('Units');
  }
  await action('back'); await home();

  await press('Delete','1','2','0');
  await page.click('#more'); await action('deals');
  await layout('Deals');
  await shot('9-deals');
  check('17 sale price and savings', await read('.value') === '90.00' && (await read('.detail')).includes('30.00'));
  await action('edit-percent');
  await layout('Percent editor');
  await action('num-3'); await action('num-0'); await action('accept');
  await title('Deals & bills');
  check('17 custom percentage', await read('.value') === '84.00');
  await action('cycle'); await layout('Offers'); await action('deal-split');
  await wait('[data-action="edit-people"]');
  await action('edit-people'); await action('num-3'); await action('accept');
  await wait('[data-action="edit-people"]');
  await action('edit-percent'); await action('num-1'); await action('num-5'); await action('accept');
  await wait('[data-action="edit-people"]');
  await shot('10-split');
  await layout('Split');
  check('17 split 120 with 15% for three', await read('.value') === '46.00');
  await action('use'); await home();
  check('17 Use result carries answer into keypad', await read('#answer') === '46');

  // Mock only the rate provider so tests are independent of network and date.
  let fail = false;
  const requests = [];
  await page.setRequestInterception(true);
  async function rateEndpoint(req) {
    if (!req.url().startsWith('https://api.frankfurter.dev/')) return req.continue();
    requests.push(req.url());
    const {date, rates} = getRates();
    const body = Object.entries(rates).map(([quote,rate])=>({date,base:'USD',quote,rate}));
    await req.respond({status:200, headers:{'Access-Control-Allow-Origin':'*'}, contentType:'application/json',
      body:JSON.stringify(fail ? [] : body)});
  }
  page.on('request',rateEndpoint);
  await page.click('#fx');
  await page.waitForFunction(() => document.querySelector('.refresh')?.textContent.includes('Updated'));
  await layout('Currency');
  await shot('11-currency');
  const previous = await read('.value');
  await action('from');
  await layout('FX picker');
  check('18 full currency name shown on focus', (await read('#currency-name')).includes('Euro'));
  await shot('12-codes');
  for (const region of regions) {
    await action('region-' + region.id);
    for (const [i,codes] of region.ranges.entries()) {
      if (i) await action('range-' + i);
      await layout(region.title + ' ' + i);
      const visible = await page.$$eval('[data-action^="pick-"]', buttons => buttons.map(b => b.textContent));
      check('18 all codes in ' + region.title + ' ' + codes[0], visible.join() === codes.join());
      if (region.id === 'africa' && i === 0) await shot('12-africa');
    }
    await key('Escape');
    check('18 Back restores ' + region.title, await id() === 'region-' + region.id);
  }
  await action('region-africa'); await action('range-1'); await action('pick-ZWG'); await title('Currency');
  check('18 choosing a regional code returns directly to From', await id() === 'from' && await read('.sub') === '46 ZWG');
  await action('from');
  check('18 the current pair is always in the shortcuts', await id() === 'pick-ZWG');
  await action('pick-USD'); await title('Currency');
  await action('to'); await action('pick-GBP'); await title('Currency');
  check('18 currency pair changed', (await read('.value')).endsWith(' GBP') && await read('.sub') === '46 USD' && previous !== await read('.value'));
  fail = true;
  await action('refresh');
  await page.waitForFunction(() => document.querySelector('.foot')?.textContent.includes('failed'));
  check('18 invalid refresh preserves dated table, no amounts in URLs', requests.length === 2 &&
    requests.every(u => u === 'https://api.frankfurter.dev/v2/rates?base=USD') && (await read('.refresh')).includes(getRates().date) && (await read('.value')).includes('GBP'));
  await action('back'); await home();
  await page.click('#more'); await shot('13-more'); await layout('More');
  await action('mem-save'); await action('pins');
  await layout('Pins'); await shot('14-pins');
  await action('favorite-3'); await action('edit-amount'); await layout('Editor');
  await action('num-3'); await action('num-2'); await action('accept'); await title('Units');
  await action('use'); await home();
  check('19 pinned °F to °C, 32 → 0 across five levels', await read('#answer') === '0');
  await page.click('#more'); await action('mem-recall'); await home();
  check('19 memory recall', await read('#answer') === '46');
  await page.click('#more'); await action('pins'); await action('favorite-0');
  await action('edit-amount'); await action('num-7'); await action('accept');
  await title('Units'); await key('Escape'); await title('Favourites');
  await key('Escape'); await title('More'); await action('mem-save');
  check('19 leaving a favourite drops its edited amount', await read('#memory') === '46');
  await key('Escape'); await home();
  await page.click('#science'); await shot('15-science'); await layout('Scientific');
  await action('math-square'); await home();
  check('19 scientific square returns to the Scientific shortcut', await read('#answer') === '2116' && await id() === 'science');
  await page.click('#more'); await action('private');
  await layout('Private'); await action('back'); await home();
  await press('Delete','9','8','7');
  await page.click('#units');
  const stored = await page.evaluate(() => JSON.stringify({...localStorage}));
  check('20 private amounts are absent from storage', !stored.includes('987') && !stored.includes('calculator:state'));
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide')));
  await home();
  check('20 private totals and memory clear when hidden', await read('#answer') === '0' && !(await read('#flags')).includes('M'));
  await press('Delete','5','2'); await page.click('#more'); await action('private'); await action('back'); await home();
  await press('+');
  check('20 disabling privacy cannot save the private amount', await read('#answer') === '0' &&
    !(await page.evaluate(() => localStorage.getItem('calculator:state'))).includes('52'));
  await page.click('#pencil');
  await page.keyboard.type('120 - 25% USD to EUR');
  await key('Enter'); await title('Currency');
  check('20 pencil combines a discount and conversion', await read('.sub') === '90 USD' && (await read('.value')).endsWith(' EUR'));
  await shot('16-shopping');
  await key('Escape'); await home();
  await page.setRequestInterception(false);
  page.off('request',rateEndpoint);
  check('21 tool labels and controls fit the lens', clips.length === 0, JSON.stringify(clips));
  await page.reload();
}
