// A drag whose end never arrives must not stall the tiler: KWin is the authority on whether a drag is
// happening, and the `manual` flag only a cache of it.
import assert from 'node:assert';
import { createWorld, same, show } from './harness/fake-kwin.mjs';

const W = await createWorld(process.argv, { bars: true });
const { ws } = W;
const g = (w) => w._g;
const settle = (n = 4) => W.settle({ n });
const shove = (w, x, y) => { w._g = { ...w._g, x, y }; w.frameGeometryChanged.emit(); };

const a = W.open('a'), b = W.open('b');
settle();
const slotB = { ...g(b) };
assert.ok(!same(g(a), g(b)), 'tiled side by side to begin with');

b.interactiveMoveResizeStarted.emit();
shove(b, 400, 300);
settle(6);                                  // no interactiveMoveResizeFinished is ever emitted
console.log('1 arrasto sem fim:', show([a, b]));
assert.ok(same(g(b), slotB), 'b should have been put back in its slot: ' + show([b]));

b.interactiveMoveResizeStarted.emit();
b.move = true;
shove(b, 400, 300);
settle(6);
console.log('2 arrasto em curso:', show([a, b]));
assert.ok(!same(g(b), slotB), 'a window under the cursor must not be yanked back mid-drag');

// Checked before any reconcile, which would also notice the drag has ended, by polling grabbedNow().
b.move = false;
ws.cursorPos = { x: g(a).x + g(a).width / 2, y: g(a).y + g(a).height / 2 };
b.moveResizedChanged.emit();
console.log('3 solto no centro de a:', show([a, b]));
assert.ok(same(g(a), g(b)), 'moveResizedChanged alone ends the drag: dropped on the middle, they stack: ' + show([a, b]));
settle();
assert.ok(same(g(a), g(b)), 'and stay stacked: ' + show([a, b]));

console.log('sim12 ok');
