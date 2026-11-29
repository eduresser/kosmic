// A stack is dragged whole, as upstream's Super+drag: its members land together, carry the largest
// minimum among them, and are not left standing in the old slot while the drag is under way.
import assert from 'node:assert';
import { createWorld, same, show } from './harness/fake-kwin.mjs';

const W = await createWorld(process.argv, { bars: true, ui: { dragTimer: { interval: 0, restart() {} } } });
const { ws, focus, wins } = W;
const g = (w) => ({ ...w._g });
const settle = () => W.settle({ n: 8, step: 1600 });
const outlines = [];
ws.showOutline = (r) => outlines.push({ ...r });
const centre = (w) => ({ x: w._g.x + w._g.width / 2, y: w._g.y + w._g.height / 2 });
const stackOn = (w, t) => { const c = centre(t); W.drop(w, c.x, c.y); settle(); };
function start(w) { focus(w); w.interactiveMoveResizeStarted.emit(); }
function at(w, x, y) { ws.cursorPos = { x: Math.round(x), y: Math.round(y) }; w.interactiveMoveResizeStepped.emit(); W.P.dragCommit(); }
const end = (w) => { w.interactiveMoveResizeFinished.emit(); settle(); };
const stacked = (...l) => l.every((x) => x.noBorder && same(x._g, l[0]._g));

{
  const a = W.open('a'), b = W.open('b'), c = W.open('c');
  settle();
  stackOn(b, a);
  assert.ok(stacked(a, b), 'a and b form a stack: ' + show([a, b, c]));
  const top = b, behind = a;
  start(top);
  const t = g(c);
  at(top, t.x + t.width * 0.9, t.y + t.height * 0.5);
  assert.equal(behind.opacity, 0, 'the member behind is hidden while the stack is carried');
  end(top);
  assert.equal(behind.opacity, 1, 'and shown again on the drop');
  assert.ok(stacked(a, b), 'both members land together: ' + show([a, b, c]));
  assert.ok(a._g.x > c._g.x, 'on the side of c they were dropped: ' + show([a, b, c]));

  start(top);
  const u = c._g;
  at(top, u.x + u.width / 2, u.y + u.height / 2);
  end(top);
  assert.ok(stacked(a, b, c), 'dropped on the middle of a window, the whole stack joins it: ' + show([a, b, c]));
  W.closeAll();
  settle();
}

{
  const narrow = W.open({ cls: 'narrow', minSize: { w: 400, h: 300 } });
  const wide = W.open({ cls: 'wide', minSize: { w: 1100, h: 700 } });
  const c = W.open('c');
  settle();
  stackOn(narrow, wide);
  assert.ok(stacked(narrow, wide), 'mixed minimums stack: ' + show([narrow, wide, c]));
  start(narrow);
  const t = g(c);
  outlines.length = 0;
  at(narrow, t.x + t.width * 0.1, t.y + t.height * 0.5);
  const preview = outlines[outlines.length - 1];
  assert.ok(preview && preview.width >= 1100, 'the preview already holds the widest member: ' + JSON.stringify(preview));
  end(narrow);
  assert.ok(stacked(narrow, wide), 'still one stack: ' + show([narrow, wide, c]));
  assert.ok(narrow._g.width >= 1100 && narrow._g.height >= 700, 'sized for the largest minimum: ' + show([narrow, wide, c]));
  assert.ok(narrow._g.x < c._g.x, 'left of c, where it was dropped: ' + show([narrow, wide, c]));
  W.closeAll();
  settle();
}

{
  const a = W.open('a'), b = W.open('b'), c = W.open('c');
  settle();
  stackOn(b, a);
  start(b);
  const t = g(c);
  at(b, t.x + t.width * 0.9, t.y + t.height * 0.5);
  W.close(b);
  settle();
  assert.deepEqual(wins.map((w) => w.resourceClass).sort(), ['a', 'c'], 'only the closed tab is gone');
  assert.equal(a.opacity, 1, 'the member left behind is visible again');
  const bar = W.barRects().find((r) => r.x === a._g.x && r.y + r.height === a._g.y);
  assert.ok(a.noBorder && bar, 'and still a stack of one, under its bar: ' + show([a, c]) + ' ' + JSON.stringify(W.barRects()));
  assert.ok(a._g.width > 300 && !same(a._g, c._g), 'with a slot of its own: ' + show([a, c]));
}
