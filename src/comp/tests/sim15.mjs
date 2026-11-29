// Drop-zone hysteresis: a committed zone holds until the pointer travels EDGE_BAND, so resting near a
// boundary does not flip the layout.
import assert from 'node:assert';
import { createWorld, same, show } from './harness/fake-kwin.mjs';

const scheduled = [];
const W = await createWorld(process.argv, { bars: true, ui: { dragTimer: { interval: 0, restart() { scheduled.push(this.interval); } } } });
const { ws, focus } = W;
const fire = () => W.P.dragCommit();
const zones = [];
ws.showOutline = (r) => zones.push(r);
const g = (w) => w._g;
const geo = (w) => ({ ...w._g });
const settle = () => W.settle({ n: 4 });
const step = (w, r, fx, fy) => {
  ws.cursorPos = { x: Math.round(r.x + r.width * fx), y: Math.round(r.y + r.height * fy) };
  w.interactiveMoveResizeStepped.emit();
};

const a = W.open('a'), b = W.open('b');
settle();
const target = geo(a).x < geo(b).x ? b : a;
const dragged = target === b ? a : b;
const box = geo(target);
console.log('layout:', show([a, b]));

focus(dragged);
dragged.interactiveMoveResizeStarted.emit();

step(dragged, box, 0.40, 0.5);
fire();
let n = scheduled.length;
const stackRect = zones[zones.length - 1];
assert.equal(stackRect.height, box.height - 28, 'the middle third stacks: ' + JSON.stringify(stackRect));

// Committing a zone changes the rect the next one is measured against, so without the band it flickers.
const at = { x: ws.cursorPos.x, y: ws.cursorPos.y };
const stepAt = (x, y) => { ws.cursorPos = { x: Math.round(x), y: Math.round(y) }; dragged.interactiveMoveResizeStepped.emit(); };

stepAt(at.x + 20, at.y);
assert.equal(scheduled.length, n, 'a pointer that has barely moved does not make the layout reconsider');
assert.deepEqual(zones[zones.length - 1], stackRect, 'and the placeholder does not move');

// The target now fills the work area (it grew into the dragged window's slot): zones use the live layout.
stepAt(300, at.y);
assert.ok(scheduled.length > n, 'clearly outside, it changes');
fire();
const splitRect = zones[zones.length - 1];
assert.ok(splitRect.height !== stackRect.height || splitRect.width !== stackRect.width,
  'and the placeholder becomes a split: ' + JSON.stringify(splitRect));
assert.ok(splitRect.x < g(target).x, 'on the side the pointer was: ' + JSON.stringify(splitRect));

n = scheduled.length;
stepAt(320, at.y);
assert.equal(scheduled.length, n, 'a hair further along does not flip the side');
assert.deepEqual(zones[zones.length - 1], splitRect, 'and the placeholder stays put');

dragged.interactiveMoveResizeFinished.emit();
settle();
console.log('soltou:', show([a, b]));
assert.ok(!same(g(a), g(b)), 'the two ended up in slots of their own: ' + show([a, b]));

console.log('sim15 ok');
