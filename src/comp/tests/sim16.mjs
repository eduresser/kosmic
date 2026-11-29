// A zone change lays out the WHOLE tree: the screen still shows the previous zone's shape, so a partial
// layout leaves empty slots at both ends of the move.
import assert from 'node:assert';
import { createWorld, holes, show, anyOverlap } from './harness/fake-kwin.mjs';

const W = await createWorld(process.argv, { bars: true, ui: { dragTimer: { interval: 0, restart() {} } } });
const zones = [];
W.ws.showOutline = (r) => zones.push(r);
const fire = () => W.P.dragCommit();
const g = (w) => w._g;
const geo = (w) => ({ ...w._g });
const settle = () => W.settle({ n: 4 });
const step = (w, r, fx, fy) => {
  W.ws.cursorPos = { x: Math.round(r.x + r.width * fx), y: Math.round(r.y + r.height * fy) };
  w.interactiveMoveResizeStepped.emit();
};
const AREA = { x: 8, y: 40, width: 1584, height: 952 };
// Within 10px of a slot is a gap between slots, not a hole.
const uncovered = (wins, extra = []) => holes(wins, AREA, 10, extra, { step: 12, offset: 6 });

const list = ['a', 'b', 'c', 'd', 'e'].map((c) => W.open(c));
settle();
console.log('inicial:', show(list));
const dragged = list[0];
const others = list.slice(1);
W.focus(dragged);
dragged.interactiveMoveResizeStarted.emit();

const visits = [[others[0], 0.05, 0.5], [others[1], 0.5, 0.95], [others[2], 0.95, 0.5],
                [others[3], 0.5, 0.05], [others[0], 0.95, 0.5]];
let commits = 0;
for (const [target, fx, fy] of visits) {
  const seen = zones.length;
  step(dragged, geo(target), fx, fy);
  fire();
  if (zones.length === seen) continue;
  commits++;
  const placeholder = zones[zones.length - 1];
  const bad = uncovered(others, [placeholder]);
  console.log('zona:', JSON.stringify(placeholder), 'pontos descobertos:', bad.length, '|', show(others));
  assert.equal(bad.length, 0,
    `the whole tree must be laid out again for every zone: ${bad.length} points of the screen are ` +
    `covered by nothing, starting at ${bad[0]} -- ` + show(others));
  assert.equal(anyOverlap(others), null, 'the other windows must not overlap: ' + show(others));
}
assert.ok(commits >= 3, 'the walk should have gone through at least three zones, got ' + commits);

dragged.interactiveMoveResizeFinished.emit();
settle();
console.log('soltou:', show(list));
assert.equal(uncovered(list).length, 0, 'and no empty space after the drop: ' + show(list));

console.log('sim16 ok');
