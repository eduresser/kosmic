// Moving a window right out of a nested column: as cosmic-comp, the evening press is a step of its own and at
// the edge it first takes half the strip; steps its minimum cannot fit are skipped straight to a new workspace.
import assert from 'node:assert';
import { createWorld, show } from './harness/fake-kwin.mjs';

const W = await createWorld(process.argv, { dynamic: true, announceDesktop: true, sweep: 'now' });
const { P, desks, deskOf, focus } = W;
const settle = () => W.settle({ step: 1600 });
const right = () => { P.action('window-right'); settle(); };

const a = W.open('t1'), b = W.open('t2'), c = W.open('t3');
settle();
focus(c);
right();
assert.ok(a._g.x < b._g.x && b._g.x < c._g.x && deskOf(c) === deskOf(a), '1 three columns: ' + show([a, b, c]));
assert.ok(c._g.width < a._g.width, '1 c and b still split what was b\'s slot');
right();
const widths = [a, b, c].map((w) => w._g.width);
assert.ok(Math.max(...widths) - Math.min(...widths) <= 4 && deskOf(c) === deskOf(a),
  '2 the next press evens the three columns: ' + show([a, b, c]));
right();
assert.ok(Math.abs(c._g.width - 2 * a._g.width) <= 20 && Math.abs(a._g.width - b._g.width) <= 4 && deskOf(c) === deskOf(a),
  '3 at the edge, c takes half the strip, as when it comes back from the next workspace: ' + show([a, b, c]));
right();
assert.notEqual(deskOf(c), deskOf(a), '4 only then does c leave for the next workspace');

W.closeAll();
settle();
const MIN = { w: 700, h: 80 };
const x = W.open({ cls: 'wide1', minSize: MIN }), y = W.open({ cls: 'wide2', minSize: MIN }), z = W.open({ cls: 'wide3', minSize: MIN });
settle();
assert.ok(x._g.x < y._g.x && y._g.x === z._g.x && y._g.y < z._g.y, '5 start: x | (y over z): ' + show([x, y, z]));
const before = desks.length;
focus(z);
right();
console.log('5', show([x, y, z]));
assert.notEqual(deskOf(z), deskOf(x), '5 three 700px columns do not fit and z already has half: it leaves on the first press');
assert.equal(desks.length, before + 1, '5 to a workspace made for it');
assert.equal(deskOf(y), deskOf(x), '5 and nobody else does');
assert.ok(x._g.x < y._g.x && x._g.y === y._g.y, '5 what is left stays side by side: ' + show([x, y]));
assert.equal(Math.round(z._g.width), W.area.width - 16, '5 z fills its new workspace');
console.log('OK sim40');
