import test from 'node:test';
import assert from 'node:assert/strict';
import { wrapTarget } from '../calculator/nav.js';

// The keypad has 20 controls in 4 columns: position = row * 4 + column.
//    0 C      1 back   2 %    3 ÷
//    4 7      5 8      6 9    7 ×
//    8 4      9 5     10 6   11 −
//   12 1     13 2     14 3   15 +
//   16 pencil 17 0    18 .   19 =

test('at an edge the highlight wraps to the opposite side of the same row or column', () => {
  assert.equal(wrapTarget(8, 'ArrowLeft', 4, 20), 11); // 4 to minus
  assert.equal(wrapTarget(11, 'ArrowRight', 4, 20), 8); // minus to 4
  assert.equal(wrapTarget(1, 'ArrowUp', 4, 20), 17); // back to 0
  assert.equal(wrapTarget(17, 'ArrowDown', 4, 20), 1); // 0 to back
  assert.equal(wrapTarget(16, 'ArrowLeft', 4, 20), 19); // pencil to equals
  assert.equal(wrapTarget(16, 'ArrowDown', 4, 20), 0); // pencil to C
  assert.equal(wrapTarget(3, 'ArrowUp', 4, 20), 19); // divide to equals
  assert.equal(wrapTarget(3, 'ArrowRight', 4, 20), 0); // divide to C
});

test('away from an edge, or for any other key, the browser is left to move the highlight', () => {
  assert.equal(wrapTarget(9, 'ArrowLeft', 4, 20), null);
  assert.equal(wrapTarget(9, 'ArrowUp', 4, 20), null);
  assert.equal(wrapTarget(8, 'ArrowRight', 4, 20), null);
  assert.equal(wrapTarget(8, 'ArrowUp', 4, 20), null);
  assert.equal(wrapTarget(8, 'Enter', 4, 20), null);
  assert.equal(wrapTarget(-1, 'ArrowLeft', 4, 20), null);
});
