// Drop zones are measured on the layout as it was when the drag began: a split preview reshapes the
// windows but not the 3x3 grid, so a slow pointer still reaches the middle cell and stacks.
import assert from 'node:assert';
import { createWorld, same, show } from './harness/fake-kwin.mjs';

const W = await createWorld(process.argv, { bars: true, ui: { dragTimer: { interval: 0, restart() {} } } });
const { ws, focus } = W;
const fire = () => W.P.dragCommit();
const g = (w) => ({ ...w._g });
const settle = () => W.settle({ n: 4 });

function start(w) { focus(w); w.interactiveMoveResizeStarted.emit(); }
function at(w, x, y) {
  ws.cursorPos = { x: Math.round(x), y: Math.round(y) };
  w.interactiveMoveResizeStepped.emit();
  fire();
}
function glide(w, from, to, steps) {
  for (let i = 1; i <= steps; i++) at(w, from.x + (to.x - from.x) * i / steps, from.y + (to.y - from.y) * i / steps);
}
const end = (w) => { w.interactiveMoveResizeFinished.emit(); settle(); };

{
  W.closeAll();
  const a = W.open('a'), b = W.open('b'), c = W.open('c');
  settle();
  const [left, right] = [c, b];
  const box = g(right);
  start(left);
  const edge = { x: box.x + box.width * 0.1, y: box.y + box.height * 0.5 };
  at(left, edge.x, edge.y);
  const split = g(right);
  assert.ok(!same(split, box), 'the edge cell previews a split, which reshapes the target: ' + show([right]));
  glide(left, edge, { x: box.x + box.width * 0.5, y: box.y + box.height * 0.5 }, 40);
  end(left);
  assert.ok(same(g(left), g(right)), 'gliding to the centre cell of the target as it was stacks: ' + show([a, b, c]));
  assert.equal(left.noBorder, true, 'and the dragged window joined the stack');
}

{
  W.closeAll();
  const a = W.open('a'), b = W.open('b'), c = W.open('c');
  settle();
  const before = [a, b, c].map(g);
  const own = g(a), t = g(b);
  start(a);
  at(a, t.x + t.width * 0.5, t.y + t.height * 0.05);
  assert.ok(!same(g(b), t), 'a split elsewhere took the dragged slot: ' + show([a, b, c]));
  at(a, own.x + own.width * 0.5, own.y + own.height * 0.5);
  end(a);
  [a, b, c].forEach((w, i) => assert.ok(same(g(w), before[i]),
    'returning to the slot it left restores the layout as it was: ' + show([a, b, c])));
}

{
  W.closeAll();
  const a = W.open('a'), b = W.open('b');
  settle();
  const [left, right] = g(a).x < g(b).x ? [a, b] : [b, a];
  const box = g(right);
  start(left);
  at(left, box.x + box.width * 0.9, box.y + box.height * 0.5);
  end(left);
  assert.ok(g(left).x > g(right).x && !same(g(left), g(right)), 'an outer cell still splits: ' + show([a, b]));
}
