// Live drag preview, as in cosmic-comp: the neighbours open room for the drop, and the preview is
// undone before the drop itself is applied.
import assert from 'node:assert';
import { createWorld, same, show, anyOverlap } from './harness/fake-kwin.mjs';

const BAR = 28;
const geo = (w) => ({ ...w._g });
const frac = (r, fx, fy) => [r.x + r.width * fx, r.y + r.height * fy];
const step = (W, w, x, y) => { W.ws.cursorPos = { x: Math.round(x), y: Math.round(y) }; w.interactiveMoveResizeStepped.emit(); };
// KWin moves the pointer before it reports the end of the drag, unlike the harness drop().
function dropAt(W, w, x, y) {
  W.focus(w);
  w.interactiveMoveResizeStarted.emit();
  W.ws.cursorPos = { x: Math.round(x), y: Math.round(y) };
  w.interactiveMoveResizeFinished.emit();
}
async function world() {
  const scheduled = [];
  const W = await createWorld(process.argv, { bars: true, ui: { dragTimer: { interval: 0, restart() { scheduled.push(this.interval); } } } });
  return Object.assign(W, { scheduled, fire: () => W.P.dragCommit(), settle4: () => W.settle({ n: 4 }) });
}

const W = await world();
const { ws, wins, focus, scheduled, fire, settle4: settle } = W;
const g = (w) => w._g;
const snap = () => show(wins);
const noOverlap = (msg) => assert.equal(anyOverlap(wins), null, msg + ': ' + snap());
// Earlier cases can leave wins[0] or wins[1] stacked, where dragging tears a tab out instead.
function reset(n) {
  W.closeAll();
  const out = [];
  for (let i = 0; i < n; i++) out.push(W.open('r' + i));
  settle();
  return out;
}

const a = W.open('a'), b = W.open('b'), c = W.open('c');
settle();
const before = new Map(wins.map((w) => [w, geo(w)]));
console.log('inicial:', snap());

focus(c);
c.interactiveMoveResizeStarted.emit();
for (const w of wins) assert.ok(same(g(w), before.get(w)), `${w.resourceClass} must not move when the drag starts`);

const aBox = before.get(a);
step(W, c, ...frac(aBox, 0.05, 0.5));
assert.equal(scheduled[scheduled.length - 1], 500, 'the first move out of its own slot waits 500ms');

c._g = { x: 1000, y: 700, width: g(c).width, height: g(c).height };
fire();
console.log('zona aplicada:', snap());
assert.ok(same(g(c), { x: 1000, y: 700, width: before.get(c).width, height: before.get(c).height }),
  'the dragged window belongs to the cursor, not to the layout: ' + snap());
assert.ok(g(a).x > before.get(a).x, 'a moved right to make room on its left: ' + snap());

step(W, c, ...frac(before.get(c), 0.5, 0.5));
assert.equal(scheduled[scheduled.length - 1], 150, 'later zone changes wait 150ms');
fire();
console.log('de volta:', snap());
for (const w of [a, b]) assert.ok(same(g(w), before.get(w)), `${w.resourceClass} went back where it was: ` + snap());

const settledLayout = new Map([a, b].map((w) => [w, geo(w)]));
step(W, c, ...frac(aBox, 0.05, 0.5));
for (const w of [a, b]) assert.ok(same(g(w), settledLayout.get(w)), `${w.resourceClass} must wait for the dwell: ` + snap());

fire();
const previewLayout = new Map([a, b].map((w) => [w, geo(w)]));
c.interactiveMoveResizeFinished.emit();
settle();
console.log('soltou:', snap());
for (const w of [a, b]) assert.ok(same(g(w), previewLayout.get(w)),
  `${w.resourceClass} ended where the drag had already shown it would: ` + snap());
assert.ok(g(c).x < g(a).x, 'c ended on the left of a, which is where it was dropped: ' + snap());
noOverlap('no overlap after the drop');

const held = new Map([a, b, c].map((w) => [w, geo(w)]));
focus(a);
a.interactiveMoveResizeStarted.emit();
step(W, a, ...frac(geo(b), 0.05, 0.5));
fire();
assert.ok(!same(g(b), held.get(b)) || !same(g(c), held.get(c)), 'the layout did move for the zone');
const d = W.open('d');                        // abortLive(): the snapshot no longer describes the tree
a.interactiveMoveResizeFinished.emit();
settle();
console.log('janela nova no meio:', snap());
noOverlap('no overlap after a window appeared mid-drag');

// The dwell keeps the layout still; it must not make a quick drag do nothing.
settle();
const victim = wins.find((w) => w !== d);
const victimBox = geo(victim);
focus(d);
d.interactiveMoveResizeStarted.emit();
step(W, d, ...frac(victimBox, 0.5, 0.5));
d.interactiveMoveResizeFinished.emit();
settle();
console.log('solto antes do tempo:', snap());
assert.ok(same(g(d), g(victim)), 'released over the middle of a window, it stacked with it: ' + snap());

// KWin's drop outline is itself a window, and the preview used to cancel itself one step after drawing it.
const [mover, over] = reset(2);
focus(over);
const base = geo(over);
focus(mover);
mover.interactiveMoveResizeStarted.emit();

// Absolute points: an open zone is measured against its group's rect, not the window under the pointer.
const midY = base.y + base.height / 2;
step(W, mover, 1500, midY);
fire();
assert.ok(g(over).x < base.x, 'room opened on the right, so `over` moved left: ' + snap());

const outline = W.win({ cls: 'outline', normalWindow: false });
wins.push(outline);
ws.windowAdded.emit(outline);
assert.ok(!same(g(outline), base), 'the outline window itself is never tiled');

step(W, mover, 100, midY);
fire();
console.log('apos janela nao-tilavel:', snap());
assert.ok(g(over).x >= base.x, 'the layout must still follow the pointer after the outline window appeared: ' + snap());

mover.interactiveMoveResizeFinished.emit();
settle();
W.close(outline);

settle();
const outlines = [];
ws.showOutline = (r) => outlines.push(r);
ws.hideOutline = () => {};
const drag = wins[0], onto = wins[1];
focus(drag);
drag.interactiveMoveResizeStarted.emit();
step(W, drag, ...frac(geo(onto), 0.05, 0.5));
fire();
const placeholder = outlines[outlines.length - 1];
assert.ok(placeholder, 'a placeholder was drawn');

const held2 = new Map(wins.map((w) => [w, geo(w)]));
const scheduledBefore = scheduled.length;
const drawnBefore = outlines.length;
// An open zone is measured against its group's rect (:3386), which the preview does not move, so a
// still pointer keeps its answer: this is what stops the layout oscillating.
const restingAt = { ...ws.cursorPos };
for (let i = 0; i < 5; i++) step(W, drag, restingAt.x, restingAt.y);
assert.equal(scheduled.length, scheduledBefore, 'the answer must not change while the pointer does not');
for (const w of wins) assert.ok(same(g(w), held2.get(w)), 'and nothing must move: ' + snap());
assert.equal(outlines.length, drawnBefore, 'and the placeholder must not be redrawn');

drag.interactiveMoveResizeFinished.emit();
settle();
console.log('soltou:', snap());
assert.ok(same(g(drag), placeholder),
  'the window ends exactly where the placeholder was: placeholder=' + JSON.stringify(placeholder) +
  ' window=' + JSON.stringify(geo(drag)));

const shown = [];
ws.showOutline = (r) => shown.push(r);
ws.hideOutline = () => shown.push(null);
settle();
const dragged = wins[0];
focus(dragged);
dragged.interactiveMoveResizeStarted.emit();
for (const t of wins.filter((w) => w !== dragged).map(geo)) {
  for (const [fx, fy] of [[0.5, 0.5], [0.05, 0.5], [0.5, 0.95], [0.95, 0.5]]) {
    step(W, dragged, ...frac(t, fx, fy));
    fire();
    assert.ok(shown.length > 0 && shown[shown.length - 1] !== null,
      'the placeholder must never be taken down while the drag is still going');
  }
}
dragged.interactiveMoveResizeFinished.emit();
assert.equal(shown[shown.length - 1], null, 'and must be taken down on release');

// Over a stack the dragged window leaves the tree, so the target grows into the slot it gave up.
{
  const S = await world();
  const x = S.open('x'), y = S.open('y');
  S.settle4();
  const xSlot = geo(x), ySlot = geo(y);
  const drawn = [];
  S.ws.showOutline = (r) => drawn.push(r);
  S.ws.hideOutline = () => drawn.push(null);
  S.focus(y);
  y.interactiveMoveResizeStarted.emit();
  step(S, y, ...frac(xSlot, 0.5, 0.5));
  S.fire();
  const stacked = drawn[drawn.length - 1];
  assert.ok(stacked, 'an outline was drawn');
  assert.equal(stacked.x, g(x).x, 'the placeholder is the target\'s slot: ' + JSON.stringify(stacked));
  assert.equal(stacked.width, g(x).width, 'the whole width of it');
  assert.equal(stacked.y, g(x).y + BAR, 'starting below the tab bar');
  assert.equal(stacked.height, g(x).height - BAR, 'and the rest of its height');
  assert.ok(stacked.width > xSlot.width, 'the target has grown into the slot the window gave up');
  step(S, y, ...frac(ySlot, 0.5, 0.5));
  S.fire();
  assert.deepEqual(drawn[drawn.length - 1], ySlot, 'over its own slot the outline is its own slot');
  y.interactiveMoveResizeFinished.emit();
  assert.equal(drawn[drawn.length - 1], null, 'the outline is taken down when the drag ends');
}

// A client that ignored its rect teaches enforce to stop asking, but a drop is a new request.
{
  const R = await world();
  R.open('x');
  const y = R.open('y');
  R.settle4();
  const ySlot = geo(y);
  y.deaf = true;
  y._g = { ...ySlot, x: 400, y: 300 };
  y.frameGeometryChanged.emit();
  R.settle();
  assert.deepEqual(R.count(() => R.settle()), [], 'the refusal took hold: the tiler stopped asking');
  y.deaf = false;
  dropAt(R, y, ...frac(ySlot, 0.5, 0.5));
  R.settle4();
  console.log('solto na propria zona:', show(R.wins));
  assert.ok(same(g(y), ySlot), 'dropped back on its own slot, y is asked again and takes it: ' + show(y));
}

console.log('sim14 ok');
