// The tab bar as upstream's header: a tab dragged off the bar leaves the stack alone, a press on its
// left end carries the stack whole, and the move starts where the cursor is.
import assert from 'node:assert';
import { createWorld, advance, same, show } from './harness/fake-kwin.mjs';

const started = [];
const W = await createWorld(process.argv, { bars: true, ui: { dragTimer: { interval: 0, restart() {} }, startMove: (id) => started.push(id) } });
const { ws } = W;
const settle = () => W.settle({ n: 4 });
const centre = (w) => ({ x: w._g.x + w._g.width / 2, y: w._g.y + w._g.height / 2 });
// KWin answers StartMove by grabbing the window the id names.
function kwinMoves(world, w, x, y) {
  w.interactiveMoveResizeStarted.emit();
  world.ws.cursorPos = { x: Math.round(x), y: Math.round(y) };
  w.interactiveMoveResizeStepped.emit();
  world.P.dragCommit();
  w.interactiveMoveResizeFinished.emit();
  world.settle({ n: 4 });
}
const stacked = (...l) => l.every((x) => x.noBorder && same(x._g, l[0]._g));
const barOf = (world) => world.liveBar();

const a = W.open('a'), b = W.open('b'), c = W.open('c');
settle();
{ const p = centre(a); W.drop(b, p.x, p.y); settle(); }
assert.ok(stacked(a, b), 'a and b stacked: ' + show([a, b, c]));
let bar = barOf(W);
const tabA = bar.tabs.findIndex((t) => t.title.startsWith('a'));

W.P.tabDragOut(bar.id, tabA);
assert.deepEqual(started, [a.internalId], 'tearing a tab off moves that window, not the one shown');
kwinMoves(W, a, c._g.x + c._g.width * 0.9, c._g.y + c._g.height / 2);
assert.equal(a.noBorder, false, 'the torn-off tab gets its decoration back: ' + show([a, b, c]));
assert.ok(!same(a._g, b._g) && a._g.x > c._g.x, 'and lands alone beside c: ' + show([a, b, c]));
assert.ok(b.noBorder && barOf(W), 'what is left stays a stack of one under its bar: ' + show([a, b, c]));

{ const p = centre(b); W.drop(a, p.x, p.y); settle(); }
assert.ok(stacked(a, b), 'stacked again: ' + show([a, b, c]));
bar = barOf(W);
started.length = 0;
W.P.barDrag(bar.id);
const shown = [a, b].find((x) => x.internalId === started[0]);
assert.ok(shown, 'the left end of the bar moves the window on show: ' + started);
kwinMoves(W, shown, c._g.x + c._g.width * 0.9, c._g.y + c._g.height / 2);
assert.ok(stacked(a, b) && a._g.x > c._g.x, 'and the whole stack goes with it: ' + show([a, b, c]));

// A tear-off whose move never started does not linger into a later Super+drag.
bar = barOf(W);
W.P.tabDragOut(bar.id, bar.tabs.findIndex((t) => t.title.startsWith('a')));
advance(5000);
kwinMoves(W, a, c._g.x + c._g.width * 0.1, c._g.y + c._g.height / 2);
assert.ok(stacked(a, b), 'a later Super+drag still carries the stack: ' + show([a, b, c]));

// Without the outline plugin KWin's own Move action stands in, on the window that was torn off.
{
  const V = await createWorld(process.argv, { bars: true, ui: { dragTimer: { interval: 0, restart() {} } } });
  let moved = null;
  V.ws.slotWindowMove = () => { moved = V.ws.activeWindow; };
  const x = V.open('x'), y = V.open('y');
  V.settle({ n: 4 });
  { const p = centre(x); V.drop(y, p.x, p.y); V.settle({ n: 4 }); }
  const vb = barOf(V);
  V.P.tabDragOut(vb.id, vb.tabs.findIndex((t) => t.title.startsWith('x')));
  assert.equal(moved, x, 'the fallback activates the torn-off window and starts KWin\'s move on it');
}
