import test from 'node:test';
import assert from 'node:assert/strict';
import { settings, screen } from '../calculator/screens.js';

test('preferences accept known pairs and recover after damaged storage', () => {
  const prefs = settings({private:'yes',unit:'bogus',pairs:{length:{id:'mass',from:'kg',to:'lb'}},
    pins:[null, {id:'fx',from:'bad',to:'USD'}, {id:'mass',from:'kg',to:'kg'}, {id:'fx',from:'EUR',to:'USD'}]});
  assert.equal(prefs.private,false);
  assert.equal(prefs.unit,'temperature');
  assert.deepEqual(prefs.pins,[{id:'fx',from:'EUR',to:'USD'}]);
  assert.deepEqual(prefs.pairs.length,{id:'length',from:'km',to:'mi'});
  assert.deepEqual(settings({pins:[]}).pins,[]);
});

test('sound is opt-in even with older or malformed preferences', () => {
  for (const raw of [undefined, {}, {sound:'true'}, {sound:1}, {sound:false}]) {
    assert.equal(settings(raw).sound,false);
  }
  const prefs = settings({sound:true, private:true});
  assert.equal(prefs.sound,true);
  assert.equal(prefs.private,true);
  const html = screen({page:'more',prefs,memory:null});
  assert.match(html,/data-action="sound"[^>]*aria-pressed="true"[^>]*>Sound · On/);
});

test('half cents round consistently and uneven splits are marked approximate', () => {
  const model = {page:'deals', deal:'split', people:2, percents:{split:0}};
  for (const [amount,text] of [[2.01,'≈ 1.01'],[1.01,'≈ 0.51'],[2,'1.00']]) {
    const html = screen({...model, amount});
    assert.ok(html.includes('>' + text + '</p>'), text);
  }
});
