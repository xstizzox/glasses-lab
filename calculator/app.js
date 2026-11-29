// Connects the page to the logic in calc.js. All the calculating is there;
// this file only listens to the keys and the pencil and updates the display.

import { createState, press, write, view, save, restore } from './calc.js';
import { wrapTarget } from './nav.js';

// All pages under this address share one storage area, so the entry carries
// the app's name.
const STORE = 'calculator:state';

const label = document.getElementById('label');
const line = document.getElementById('line');
const answer = document.getElementById('answer');
const pad = document.getElementById('pad');
const pencil = document.getElementById('pencil');

let state;
try {
  state = restore(localStorage.getItem(STORE));
} catch {
  state = createState(); // storage unavailable: carry on without it
}

// Long answers get smaller type so they stay inside the display.
function sizeFor(text) {
  const isNumber = /^[-\d.e+]+$/.test(text);
  if (!isNumber) return text.length <= 2 ? '' : 's3';
  if (text.length <= 7) return '';
  if (text.length <= 10) return 's2';
  if (text.length <= 14) return 's3';
  return 's4';
}

function render() {
  const shown = view(state);
  label.textContent = shown.label;
  label.classList.toggle('note', state.note !== null);
  line.textContent = shown.line;
  answer.textContent = shown.answer;
  answer.className = sizeFor(shown.answer);
}

function update(next) {
  state = next;
  render();
  try {
    localStorage.setItem(STORE, save(state));
  } catch {
    // storage full or unavailable: the calculator still works
  }
}

// Keys. Selecting a key on the glasses arrives as an ordinary click.
pad.addEventListener('click', (event) => {
  const key = event.target.closest('button[data-key]');
  if (key) update(press(state, key.dataset.key));
});

// Edges. The browser moves the highlight between keys on its own; this only
// steps in when a swipe would run off the keypad, and wraps to the other side.
const COLUMNS = 4;
pad.addEventListener('keydown', (event) => {
  const controls = [...pad.querySelectorAll('button, input')];
  const target = wrapTarget(controls.indexOf(event.target), event.key, COLUMNS, controls.length);
  if (target === null) return;
  event.preventDefault(); // replace the browser's own move for this one swipe
  controls[target].focus();
});

// Pencil. The glasses' writing and dictation panel fills the field and then
// reports the finished text. "change" is the normal signal; if only "input"
// arrives, the text is read after a short pause instead.
let pause = null;
function readPencil() {
  clearTimeout(pause);
  pause = null;
  const text = pencil.value;
  pencil.value = '';
  if (text.trim() !== '') update(write(state, text));
}
pencil.addEventListener('change', readPencil);
pencil.addEventListener('input', () => {
  clearTimeout(pause);
  pause = setTimeout(readPencil, 1000);
});

render();
document.querySelector('button[data-key="5"]').focus();

// Offline. A helper keeps a copy of the app on the device so it also opens
// with no connection. Without it the calculator still works, only online.
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
