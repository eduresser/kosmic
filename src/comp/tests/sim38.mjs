// Up and down have no workspace to fall back on: a window grows into the row above keeping its width, spreads
// across only at the top, every press shows, nobody goes under the 120px floor, and a step that does not fit changes nothing.
import assert from 'node:assert';
import { createWorld, show } from './harness/fake-kwin.mjs';

const W = await createWorld(process.argv);
const { P, area, focus } = W;
const GAP = 8;
const FLOOR = 120;
const top = area.y + GAP;
const bottom = area.y + area.height - GAP;
const fullWidth = area.width - 2 * GAP;
const geo = { x: 100, y: 100, width: 900, height: 700 };
const SHORT = { width: 500, height: 80 };
const settle = () => W.settle({ n: 8, step: 1600 });

const shorts = ['short1', 'short2', 'short3'].map((cls) => W.open({ cls, minSize: { w: SHORT.width, h: SHORT.height }, geo }));
settle();
const s = W.open({ cls: 'wide', minSize: { w: 930, h: 650 }, geo });
settle();
let all = [...shorts, s];
const snap = () => show(all);
const press = (dir) => {
  focus(s);
  P.action('window-' + dir);
  const at = snap();
  settle();
  assert.equal(snap(), at, dir + ': no state that changes on its own afterwards');
};
const setShortMin = (height) => { for (const w of shorts) w.minSize = { width: SHORT.width, height }; settle(); };

assert.ok(shorts.every((w) => w._g.height >= FLOOR), '1 the floor holds while there is room: ' + snap());
press('left');
const row = { ...s._g };
assert.ok(s._g.x === area.x + GAP && s._g.y + s._g.height === bottom && s._g.y > top, '1 wide sits bottom left, beside a short one: ' + snap());

press('up');
console.log('2 up from a row:', snap());
assert.ok(s._g.y < row.y && s._g.width === row.width && s._g.x === row.x, '2 up only makes it taller: ' + snap());
press('up');
assert.ok(s._g.y === top && s._g.y + s._g.height === bottom && s._g.width === row.width, '2 and again, to the full height: ' + snap());

// Taller short windows still fit stacked beside the column, but not above or below the wide one.
setShortMin(250);
const column = snap();
for (const dir of ['up', 'down']) {
  press(dir);
  assert.equal(snap(), column, '2 with taller short windows ' + dir + ' does not fit and changes nothing');
}
setShortMin(SHORT.height);

const tall = snap();
press('up');
assert.equal(snap(), tall, '3 at the top, spreading across would put three short windows under the floor: nothing happens');
assert.ok(all.every((w) => w._g.height >= FLOOR), '3 nobody under the floor: ' + snap());

const [b1, b2, b3] = shorts;
W.close(b3);
all = [b1, b2, s];
settle();
press('up');
console.log('4 up at the top with two short windows:', snap());
assert.ok(s._g.y === top && s._g.width === fullWidth, '4 with room for the floor, it spreads across: ' + snap());
assert.ok([b1, b2].every((w) => w._g.y > s._g.y + s._g.height && w._g.height >= FLOOR), '4 with the short ones below it, none under the floor');
const spread = snap();
press('up');
assert.equal(snap(), spread, '4 up again changes nothing');

const ys = [];
for (let i = 0; i < 2; i++) {
  const was = snap();
  press('down');
  assert.notEqual(snap(), was, '5 every down shows: ' + snap());
  ys.push(s._g.y);
}
assert.ok(ys[0] < ys[1], '5 one row further each time: ' + ys);
console.log('OK sim38');
