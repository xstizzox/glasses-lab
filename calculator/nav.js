// Wrap-around for a grid of keys.
//
// The glasses' browser moves the highlight between keys by itself, but it
// stops at the edges. One more swipe at an edge should carry on from the
// opposite side: left from 4 lands on the minus key.
//
// Positions count along the rows: position = row * columns + column.
// Returns the position to jump to, or null when the browser should handle
// the key as usual.
export function wrapTarget(position, key, columns, count) {
  if (position < 0 || position >= count) return null;
  const rows = Math.ceil(count / columns);
  const row = Math.floor(position / columns);
  const column = position % columns;

  if (key === 'ArrowLeft' && column === 0) return row * columns + columns - 1;
  if (key === 'ArrowRight' && column === columns - 1) return row * columns;
  if (key === 'ArrowUp' && row === 0) return (rows - 1) * columns + column;
  if (key === 'ArrowDown' && row === rows - 1) return column;
  return null;
}

const steps = { ArrowLeft:-1, ArrowRight:1, ArrowUp:-4, ArrowDown:4 };

function keypadStep(keys, current, key) {
  const keysInOrder = [...keys.querySelectorAll('button, input')];
  const index = keysInOrder.indexOf(current);
  if (index < 0) return null;
  const edge = wrapTarget(index, key, 4, keysInOrder.length);
  return { target:keysInOrder[edge ?? index + steps[key]], custom:edge !== null };
}

// On a panel, a horizontal swipe past the last button continues on the
// next row. This also gets a wearer out of a one-button row like Back.
// Use overlap instead of equality of rounded centres on fractional screens.
function panelStep(sheet, current, key) {
  const buttons = [...sheet.querySelectorAll('button:enabled')];
  const index = buttons.indexOf(current);
  if (index < 0 || buttons.length < 2) return null;
  const box = current.getBoundingClientRect();
  const sameRow = r => r.bottom > box.top && r.top < box.bottom;
  if (key === 'ArrowLeft' || key === 'ArrowRight') {
    const target = buttons[(index + steps[key] + buttons.length) % buttons.length];
    return { target, custom:!sameRow(target.getBoundingClientRect()) };
  }

  const down = key === 'ArrowDown';
  const order = down ? buttons : [...buttons].reverse();
  const candidates = order.map(el => ({el, r:el.getBoundingClientRect()}));
  const nearest = candidates.find(({r}) => down ? r.top >= box.bottom : r.bottom <= box.top);
  const row = (nearest ?? candidates[0]).r;
  const x = r => (r.left + r.right) / 2;
  const distance = item => Math.abs(x(item.r) - x(box));
  const best = candidates.filter(({r}) => r.bottom > row.top && r.top < row.bottom)
    .reduce((a,b) => distance(b) < distance(a) - .5 ? b : a);
  // Chromium can skip a small centre control (e.g. Swap) when leaving a
  // much wider button. Resolve only these uneven rows and the wrap ourselves.
  return {target:best.el, custom:!nearest || Math.abs(best.r.width - box.width) > 1};
}

// Let the glasses handle ordinary spatial navigation within a regular grid.
// On browsers without spatial navigation, finish an unhandled move once on
// keyup (or on the next frame for hosts sending just a keydown).
export function bindNavigation(keys, sheet, onMove) {
  let last, held, pending;
  const visible = el => el?.isConnected && !el.disabled && el.getClientRects().length > 0;
  const focus = el => el.focus({preventScroll:true});
  const first = () => (sheet.hidden ? keys : sheet).querySelector('button:enabled');

  function recover() {
    if (document.hidden || !visible(last)) return;
    if (document.activeElement === document.body ||
        (held === last && document.activeElement === first() && first() !== last)) focus(last);
  }
  function remember(e) {
    // The host may first focus the document, then the first button after a
    // history change. Keep the requested destination until real input arrives.
    if (held && e.target === first() && e.target !== held && visible(held)) {
      requestAnimationFrame(recover);
      return;
    }
    if (e.target.matches('button, input')) {
      last = e.target;
      // Only a swipe owns a pending step. Focus restoration and rendering
      // stay silent, whether the browser or our fallback moved the highlight.
      if (pending && last !== pending.start) {
        pending = null;
        onMove();
      }
    }
  }
  function finish() {
    const step = pending;
    if (step && document.activeElement === step.start && visible(step.target)) focus(step.target);
    pending = null;
  }
  function swipe(e, start, lost = false) {
    if (e.defaultPrevented || e.isComposing || e.ctrlKey || e.metaKey || e.altKey || !steps[e.key]) return;
    const move = sheet.hidden ? keypadStep(keys, start, e.key) : panelStep(sheet, start, e.key);
    if (!move?.target || move.target === start) return;
    const step = pending = {start, target:move.target};
    if (lost || move.custom) {
      e.preventDefault();
      focus(move.target);
      pending = null;
      return;
    }
    requestAnimationFrame(() => { if (pending === step) finish(); });
  }
  for (const root of [keys, sheet]) {
    root.addEventListener('focusin', remember);
    root.addEventListener('focusout', () => requestAnimationFrame(recover));
    root.addEventListener('keydown', e => swipe(e,e.target));
  }
  // Recover a swipe that the host sent to the root while moving focus. Never
  // handle a normal button event a second time or generate a synthetic click.
  document.addEventListener('keydown', e => {
    held = null;
    pending = null;
    if ((e.target === document.body || e.target === document.documentElement) && visible(last)) {
      swipe(e, last, true);
    }
  }, true);
  document.addEventListener('pointerdown', () => { held = pending = null; }, true);
  document.addEventListener('keyup', e => { if (steps[e.key]) finish(); });
  window.addEventListener('focus', recover);
  document.addEventListener('visibilitychange', recover);

  return function focusDestination(el) {
    pending = null;
    held = last = el;
    focus(el);
    requestAnimationFrame(recover);
    setTimeout(() => { if (held === el) held = null; }, 450);
  };
}
