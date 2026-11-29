// Minimums that cannot all be met: windows may overlap, but never leave the work area, the work area is
// never left with a hole, and no window ends up below its own minimum. Holes are checked on the rects the
// tiler asks for, since the fake client clamps what lands and would hide a slot left short. A known minimum
// is asked for in full, so no window first lands off screen and is moved back.
import assert from 'node:assert';
import { createWorld, holes, show, fmt } from './harness/fake-kwin.mjs';

const w = await createWorld(process.argv);
const GAP = 12;
const geo = { x: 100, y: 100, width: 900, height: 700 };
const open = (cls, min) => w.open({ cls, minSize: min, geo });
const settle = () => w.settle({ n: 8, step: 1600 });
const gaps = () => holes([], w.area, GAP, Object.values(w.wanted()));
const lo = (x) => ({ w: Math.max(x.minSize.width, x.floor.width), h: Math.max(x.minSize.height, x.floor.height) });
function noneBelow(writes, msg) {
  for (const { w: x, g } of writes) {
    const m = lo(x);
    assert.ok(g.width >= m.w && g.height >= m.h, `${msg}: asked ${x.resourceClass} for ${fmt(g)}, below ${m.w}x${m.h}`);
  }
}

// Tiled windows never leave the work area, inside the layout edge (outer + inner gap).
const EDGE = 8;
const within = (r) => r.x >= w.area.x + EDGE && r.y >= w.area.y + EDGE &&
  r.x + r.width <= w.area.x + w.area.width - EDGE && r.y + r.height <= w.area.y + w.area.height - EDGE;
function onScreen(list, msg) {
  const want = w.wanted();
  for (const x of list) {
    assert.ok(within(want[x.resourceClass]), `${msg}: ${x.resourceClass} is asked for ${fmt(want[x.resourceClass])}, off screen`);
    assert.ok(within(x._g), `${msg}: ${show(x)} lies off screen`);
  }
}

const n = (k, min) => Array(k).fill(min);
const cases = [
  ['three windows, none fit beside or above another', n(3, [1000, 700])],
  ['four windows, a 2x2 grid is too tall and too wide', n(4, [900, 600])],
  ['two windows wider than half and taller than half', n(2, [1000, 700])],
  ['five narrow-but-tall windows', n(5, [500, 800])],
  ['two windows too big to share, and one with no minimum', [...n(2, [1000, 700]), [0, 0]]],
];
for (const [name, mins] of cases) {
  const list = [];
  mins.forEach(([mw, mh], i) => {
    const asks = w.requested(() => { list.push(open('stubborn' + i, { w: mw, h: mh })); settle(); });
    noneBelow(asks, name + (i === 0 ? ', alone' : ', window ' + i));
  });
  console.log(name + ':', show(list));
  assert.deepEqual(gaps(), [], name + ': the requested rects must leave no hole');
  list.forEach((x, i) => {
    const [mw, mh] = mins[i];
    assert.ok(x._g.width >= mw && x._g.height >= mh, name + ': ' + show(x) + ' is below its own minimum');
  });
  onScreen(list, name);
  assert.deepEqual(w.count(settle), [], name + ': must settle');
  for (let k = 0; k < list.length - 1; k++) {
    const asks = w.requested(() => { w.close(list.pop()); settle(); });
    if (list.length === 1) noneBelow(asks, name + ', left alone');
    assert.deepEqual(gaps(), [], name + ': hole after closing one, ' + show(list));
    onScreen(list, name + ', after closing one');
  }
  w.closeAll();
  settle();
}

// A stack takes the largest minimum of its members on each axis; closing either member in a tight layout
// leaves no hole, nothing off screen, and the survivor at or above its own minimum.
for (const first of ['wide', 'narrow']) {
  const other = open('other', { w: 500, h: 400 });
  const wide = open('wide', { w: 1100, h: 700 });
  const narrow = open('narrow', { w: 400, h: 300 });
  const third = open('third', { w: 500, h: 400 });
  settle();
  w.drop(narrow, wide._g.x + wide._g.width / 2, wide._g.y + wide._g.height / 2);
  settle();
  const name = 'stack of mixed minimums, closing ' + first;
  const all = [other, wide, narrow, third];
  console.log(name + ':', show(all));
  assert.ok(narrow.noBorder && wide.noBorder, name + ': the two are stacked');
  assert.ok(narrow._g.width >= 1100 && narrow._g.height >= 700, name + ': the stack holds its widest member: ' + show(narrow));
  const bar = (x) => ({ x: x._g.x, y: x._g.y - 28, width: x._g.width, height: 28 });
  const stackGaps = (x) => holes([], w.area, GAP, [...Object.values(w.wanted()), bar(x)]);
  assert.ok(narrow._g.x === wide._g.x && narrow._g.width === wide._g.width && narrow._g.height === wide._g.height,
    name + ': both members share one rect, so switching tabs moves nothing: ' + show([wide, narrow]));
  assert.deepEqual(stackGaps(narrow), [], name + ': no hole before closing');
  onScreen(all, name);
  const gone = first === 'wide' ? wide : narrow;
  const kept = gone === wide ? narrow : wide;
  w.close(gone);
  settle();
  const left = all.filter((x) => x !== gone);
  assert.deepEqual(stackGaps(kept), [], name + ': no hole, ' + show(left));
  onScreen(left, name + ', after closing');
  const m = kept.minSize;
  assert.ok(kept._g.width >= m.width && kept._g.height >= m.height, name + ': ' + show(kept) + ' is below its own minimum');
  assert.deepEqual(w.count(settle), [], name + ': must settle');
  w.closeAll();
  settle();
}

// A minimum only learned from overflow, and above the 75% cap on what is learned: the client still grows past
// what the tiler asks, and is moved back inside once it stops.
{
  const list = [w.open({ cls: 'a', geo }), w.open({ cls: 'b', geo }), w.open({ cls: 'big', min: { w: 1300, h: 800 }, geo })];
  settle();
  console.log('learned past the cap:', show(list));
  assert.deepEqual(gaps(), [], 'no hole: ' + show(list));
  for (const x of list) assert.ok(within(x._g), 'learned past the cap: ' + show(x) + ' lies off screen');
  assert.deepEqual(w.count(settle), [], 'learned past the cap: must settle');
  w.closeAll();
  settle();
}

// A minimum larger than the whole area (1400x900 declared on a 1280x720 screen) cannot fit anywhere: the
// request is the area, and the window sits at its top-left edge, overflowing only right and down.
{
  const area = { x: 0, y: 0, width: 1280, height: 720 };
  const s = await createWorld(process.argv, { area });
  const inArea = (r) => r.x >= area.x + EDGE && r.y >= area.y + EDGE &&
    r.x + r.width <= area.x + area.width - EDGE && r.y + r.height <= area.y + area.height - EDGE;
  const other = s.open({ cls: 'other', geo });
  const huge = s.open({ cls: 'huge', minSize: { w: 1400, h: 900 }, geo });
  s.settle({ n: 8, step: 1600 });
  const want = s.wanted();
  console.log('larger than the area:', show([other, huge]), JSON.stringify(want));
  assert.ok(inArea(want.huge) && inArea(want.other), 'both are asked for rects inside the area: ' + JSON.stringify(want));
  assert.deepEqual([huge._g.x, huge._g.y], [area.x + EDGE, area.y + EDGE], 'aligned to the top-left edge: ' + show(huge));
  assert.deepEqual(holes([], area, GAP, Object.values(want)), [], 'no hole: ' + show([other, huge]));
  assert.deepEqual(s.count(() => s.settle({ n: 8, step: 1600 })), [], 'larger than the area: must settle');
}

// A row that cannot fit shares the shortfall in proportion to the minimums rather than leaving it all to one.
// Read from the slots: each request is enlarged to its minimum.
{
  const p = open('p', { w: 1000, h: 700 });
  settle();
  const q = open('q', { w: 600, h: 700 });
  settle();
  const slot = w.slots();
  console.log('shortfall shared:', show([p, q]), JSON.stringify(slot));
  assert.ok(Math.abs(slot.p.width / 1000 - slot.q.width / 600) < 0.01,
    `both slots are the same fraction of their minimum: ${slot.p.width}/1000 vs ${slot.q.width}/600`);
  w.closeAll();
  settle();
}

// Feasible minimums: every request meets them, the layout keeps its shape where resizing suffices, and the
// first layout is already final.
const feasible = (specs) => {
  const list = [];
  const asks = w.requested(() => { for (const s of specs) { list.push(w.open({ geo, ...s })); settle(); } });
  return { list, asks };
};
{
  const { list, asks } = feasible(['a', 'b', 'c'].map((cls) => ({ cls, minSize: { w: 380, h: 600 } })));
  console.log('fits only side by side:', show(list));
  noneBelow(asks, 'three windows too tall to stack');
  assert.deepEqual(gaps(), [], 'no hole: ' + show(list));
  w.closeAll();
  settle();
}
{
  const { list, asks } = feasible([{ cls: 'a' }, { cls: 'b' }, { cls: 'c', minSize: { w: 450, h: 100 } }, { cls: 'd', minSize: { w: 450, h: 100 } }]);
  const [a, , c, d] = list;
  console.log('neighbours give way:', show(list));
  noneBelow(asks, 'a pair too wide for its half');
  assert.equal(c._g.y, d._g.y, 'c and d stay side by side; a gives way instead: ' + show(list));
  assert.ok(a._g.width < 788, 'a narrowed for them: ' + show(list));
  w.closeAll();
  settle();
}
// A feasible declared minimum is met on the first request, so neighbours are not laid out twice.
{
  const a = w.open({ cls: 'a', geo }), b = w.open({ cls: 'b', geo });
  settle();
  let wide;
  const first = w.requested(() => { wide = w.open({ cls: 'wide', minSize: { w: 900, h: 100 }, geo }); });
  console.log('declared 900 beside two:', show([a, b, wide]));
  noneBelow(first, 'the first layout with a 900 minimum');
  assert.ok(first.some(({ w: x }) => x === wide), 'the new window was placed');
  assert.deepEqual(w.count(settle), [], 'the layout settles without another write');
  assert.deepEqual(gaps(), [], 'and leave no hole: ' + show([a, b, wide]));
  w.closeAll();
  settle();
}
