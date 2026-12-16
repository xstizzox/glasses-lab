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

// Panels have different numbers of columns. Move by the visible rows, so the
// layout stays predictable even when a button is disabled or spans two cells.
export function moveInSheet(sheet, current, key) {
  const rows = new Map();
  for (const el of sheet.querySelectorAll('button:enabled')) {
    const rect = el.getBoundingClientRect();
    const y = Math.round(rect.top + rect.height / 2);
    if (!rows.has(y)) rows.set(y, []);
    rows.get(y).push({el, x:rect.left + rect.width / 2});
  }
  const lines = [...rows.values()];
  const i = lines.findIndex(row => row.some(c => c.el === current));
  if (i < 0) return;
  const row = lines[i];
  const j = row.findIndex(c => c.el === current);
  if (key === 'ArrowLeft' || key === 'ArrowRight') {
    row[(j + (key === 'ArrowLeft' ? -1 : 1) + row.length) % row.length].el.focus();
    return;
  }
  const next = lines[(i + (key === 'ArrowUp' ? -1 : 1) + lines.length) % lines.length];
  const distance = item => Math.abs(item.x - row[j].x);
  next.reduce((best,c) => distance(c) < distance(best) ? c : best).el.focus();
}
