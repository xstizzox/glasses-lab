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
