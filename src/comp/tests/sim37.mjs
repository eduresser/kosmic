// Minimums that cannot all be met: windows may overlap, but the work area is never left with a hole,
// and no window ends up below its own minimum.
import assert from 'node:assert';
import { createWorld, holes, show } from './harness/fake-kwin.mjs';

const w = await createWorld(process.argv);
const GAP = 12;
const geo = { x: 100, y: 100, width: 900, height: 700 };
const open = (cls, min) => w.open({ cls, minSize: min, geo });
const settle = () => w.settle({ n: 8, step: 1600 });
const gaps = () => holes(w.onDesk(), w.area, GAP);

const n = (k, min) => Array(k).fill(min);
const cases = [
  ['three windows, none fit beside or above another', n(3, [1000, 700])],
  ['four windows, a 2x2 grid is too tall and too wide', n(4, [900, 600])],
  ['two windows wider than half and taller than half', n(2, [1000, 700])],
  ['five narrow-but-tall windows', n(5, [500, 800])],
  ['two windows too big to share, and one with no minimum', [...n(2, [1000, 700]), [0, 0]]],
];
for (const [name, mins] of cases) {
  const list = mins.map(([mw, mh], i) => open('stubborn' + i, { w: mw, h: mh }));
  settle();
  console.log(name + ':', show(list));
  assert.deepEqual(gaps(), [], name + ': the work area must have no hole');
  list.forEach((x, i) => {
    const [mw, mh] = mins[i];
    assert.ok(x._g.width >= mw && x._g.height >= mh, name + ': ' + show(x) + ' is below its own minimum');
  });
  assert.deepEqual(w.count(settle), [], name + ': must settle');
  for (let k = 0; k < list.length - 1; k++) {
    w.close(list.pop());
    settle();
    assert.deepEqual(gaps(), [], name + ': hole after closing one, ' + show(list));
  }
  w.closeAll();
  settle();
}
console.log('OK sim37');
