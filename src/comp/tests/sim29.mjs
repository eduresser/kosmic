// A client that rounds its height down to a cell grid lands a pixel short; that must not count as refusing its
// slot, or a later layout skips the write and leaves wallpaper. A refusal means "handed this, from here, did not move".
import assert from 'node:assert';
import { createWorld, holes, show } from './harness/fake-kwin.mjs';

const W = await createWorld(process.argv);
const { P, wins, focus } = W;
const GAP = 8;
const settle = (n) => W.settle({ n });
const gaps = () => holes(wins, W.area, GAP, [], { step: 16, offset: 4 });

for (const cls of ['a', 'b', 'c', 'd', 'e']) W.open({ cls, cell: 1 });
settle(10);
console.log('1 five cell-grid clients:', show(wins));
assert.deepEqual(gaps(), [], 'no wallpaper showing through: ' + show(wins));
// Re-asking a settled window only replays its resize animation, so nothing should be written.
assert.deepEqual(W.count(() => settle(10)), [], 'a settled layout writes nothing');

const DIRS = ['left', 'right', 'up', 'down'];
let seed = 7;
const rnd = (n) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % n; };
for (let i = 0; i < 600; i++) {
  focus(wins[rnd(wins.length)]);
  P.action('window-' + DIRS[rnd(DIRS.length)]);
  settle(2);
  assert.deepEqual(gaps(), [], `step ${i}: wallpaper showing through -- ${show(wins)}`);
}
console.log('2 after 600 moves:', show(wins));

// A refusal must expire once the window leaves that position, or a later layout reusing the rect skips it.
W.closeAll();
const x = W.open('x'), y = W.open('y');
settle(10);
const slot = { ...x._g };

x.deaf = true;
x._g = { x: 1070, y: 500, width: 522, height: 300 };
x.frameGeometryChanged.emit();
settle(10);
assert.notEqual(Math.round(x._g.x), slot.x, 'it did not take the rect it was handed: ' + show([x, y]));

x.deaf = false;
x._g = { x: 300, y: 300, width: 400, height: 300 };
x.frameGeometryChanged.emit();
settle(10);
console.log('3 end:', show([x, y]));
assert.ok(['x', 'y', 'width', 'height'].every((k) => Math.abs(x._g[k] - slot[k]) <= 1),
  'a window that has moved since it refused is asked again, and put back: ' + show([x, y]));
assert.deepEqual(gaps(), [], 'and its slot is not left showing the wallpaper: ' + show([x, y]));
console.log('sim29 ok');
