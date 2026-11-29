// Dragging windows round the tree never leaves it in a state the tiler has to `audit:`-repair, nor a hole.
import assert from 'node:assert';
import { createWorld, holes, show } from './harness/fake-kwin.mjs';

// The oracle is the absence of `audit:` lines, so first prove an inconsistent tree really yields one.
{
  const p = await createWorld(process.argv, { desktops: 2 });
  p.open('a');
  const moved = p.open('b');
  p.settle({ n: 2 });
  moved.desktops = [p.at(1)];
  p.settle({ n: 2 });
  assert.ok(p.audit().length > 0, 'a window moved behind the tiler\'s back is reported as an audit: line');
}

const W = await createWorld(process.argv, {
  bars: true, ui: { dragTimer: { interval: 0, restart() {} }, showZone: () => true, hideZone() {} },
});
const { P, ws, wins, focus } = W;
const GAP = 8;
const settle = () => W.settle({ n: 2 });

// Mid-drag the placeholder slot is legitimately empty, so only the repair log is checked.
const checkAudit = (where) => assert.deepEqual(W.audit(), [], where + ': the tiler had to repair its own tree');
function check(where) {
  checkAudit(where);
  const hole = holes(wins, W.area, GAP, W.barRects(), { step: 16, offset: 4 });
  assert.deepEqual(hole, [], `${where}: wallpaper showing through -- ${show(wins)}`);
}
const inLayout = (where) => {
  for (const w of wins) assert.ok(w._g.width > 100 && w._g.height > 100, `${where}: ${w.resourceClass} was left outside the layout: ${show(wins)}`);
};

function drag(w, points) {
  focus(w);
  w.interactiveMoveResizeStarted.emit();
  for (const [x, y] of points) {
    ws.cursorPos = { x, y };
    w.interactiveMoveResizeStepped.emit();
    P.dragCommit();
    w._g = { x: x - 100, y: y - 20, width: w._g.width, height: w._g.height };
    checkAudit(`mid-drag of ${w.resourceClass} at ${x},${y}`);
  }
  w.interactiveMoveResizeFinished.emit();
  settle();
}

const five = ['a', 'b', 'c', 'd', 'e'].map((cls) => W.open(cls));
settle();
check('after opening five');

// Beyond the 32px travel threshold; covers the stack zone (middle) and the group-edge bands.
const POINTS = [
  [120, 120], [800, 500], [1480, 120], [1480, 880], [120, 880],
  [800, 80], [40, 500], [1560, 500], [800, 950], [400, 300], [1200, 700],
];
for (let round = 0; round < 3; round++) {
  for (const w of five) {
    drag(w, POINTS);
    check(`after dropping ${w.resourceClass} (round ${round})`);
  }
}
console.log('after dragging:', show(wins));
// homeOf claiming a window that no tree holds would leave it unadopted and never laid out.
inLayout('after dragging');

for (let i = 0; i < 20; i++) {
  drag(five[0], [POINTS[i % POINTS.length], POINTS[(i + 5) % POINTS.length]]);
  check('long run ' + i);
}

// Drag start/end arrive on two signals each and can interleave; a second start used to overwrite the grab
// and orphan the first placeholder.
{
  const [first, second] = wins;
  focus(first);
  first.interactiveMoveResizeStarted.emit();
  ws.cursorPos = { x: 800, y: 500 };
  first.interactiveMoveResizeStepped.emit();
  P.dragCommit();

  second.move = true;
  second.moveResizedChanged.emit();
  second.move = false;
  second.moveResizedChanged.emit();
  settle();
  check('after a second drag started under the first');

  first.interactiveMoveResizeFinished.emit();
  settle();
  check('after the first drag finally ends');
  inLayout('after interleaved drags');
}
console.log('sim28 ok');
