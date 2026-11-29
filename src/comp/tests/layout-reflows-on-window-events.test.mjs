// The tiled layout follows every window event (open, minimum, maximize, minimize, fullscreen, close,
// desktop change, work area change, windows already open at load) without overlap or a hole.
import assert from 'node:assert';
import { createWorld, anyOverlap, assertNoHole, show, same } from './harness/fake-kwin.mjs';

const GAP = 12;
const AREA = { x: 0, y: 32, width: 1600, height: 968 };
const FULL = { x: 8, y: 40, width: 1584, height: 952 };

function tidy(w, list, label, area = AREA) {
  assert.equal(anyOverlap(list), null, label + ': overlap: ' + show(list));
  assertNoHole(list, area, GAP, [], label + ': hole');
}
const inside = (list, area, label) => list.forEach((x) => {
  const g = x._g;
  assert.ok(g.x >= area.x && g.y >= area.y && g.x + g.width <= area.x + area.width &&
    g.y + g.height <= area.y + area.height, label + ': outside the work area: ' + show(x));
});

async function lifecycle(api) {
  const w = await createWorld(process.argv, { api });
  const settle = (n) => w.settle({ n });
  const a = w.open('a'), b = w.open('b'), c = w.open('c');
  assert.ok(same(a._g, { x: 8, y: 40, width: 788, height: 952 }), 'a takes the left half: ' + show(a));
  assert.ok(same(b._g, { x: 804, y: 40, width: 788, height: 472 }), 'b the top right: ' + show(b));
  assert.ok(same(c._g, { x: 804, y: 520, width: 788, height: 472 }), 'c below b: ' + show(c));

  const d = w.open({ cls: 'd', min: { w: 1000 } });
  settle();
  tidy(w, [a, b, c, d], 'a window that cannot go below 1000px wide');
  inside([a, b, c, d], AREA, 'min width');
  assert.ok(d._g.width >= 1000, 'd keeps its minimum: ' + show(d));

  b.setMaximize(true, true);
  settle();
  tidy(w, [a, c, d], 'b maximized leaves the tree');
  const e = w.open('e');
  settle();
  assert.equal(b.maximizeMode, 0, 'focusing a new window restores the maximized one');
  tidy(w, [a, b, c, d, e], 'b restored');
  inside([a, b, c, d, e], AREA, 'b restored');

  c.minimized = true; c.minimizedChanged.emit();
  settle();
  tidy(w, [a, b, d, e], 'c minimized');
  c.minimized = false; c.minimizedChanged.emit();
  settle();
  tidy(w, [a, b, c, d, e], 'c restored');

  w.close(a); w.close(e);
  settle();
  tidy(w, [b, c, d], 'a and e closed');

  const grown = { x: 0, y: 60, width: 1600, height: 940 };
  w.ws.clientArea = () => ({ ...grown });
  settle();
  inside([b, c, d], grown, 'the panel grew');
  tidy(w, [b, c, d], 'the panel grew', grown);
}

async function stateChanges(api) {
  const w = await createWorld(process.argv, { api, desktops: 2 });
  const settle = (n) => w.settle({ n });
  const a = w.open('a');
  const m = w.open({ cls: 'm', maximizeMode: 3 });
  settle();
  assert.equal(m.maximizeMode, 0, 'a window that opens maximized is tiled');
  tidy(w, [a, m], 'opened maximized');

  m.fullScreen = true; m.fullScreenChanged.emit();
  settle();
  assert.ok(same(a._g, FULL), 'a fills the area while m is fullscreen: ' + show(a));
  m.fullScreen = false; m.fullScreenChanged.emit();
  settle();
  tidy(w, [a, m], 'back from fullscreen');

  const x = w.open({ cls: 'x', min: { w: 1000 } }), y = w.open({ cls: 'y', min: { w: 1000 } });
  settle(20);
  tidy(w, [a, m, x, y], 'two windows that each need 1000px');
  inside([a, m, x, y], AREA, 'two 1000px windows');

  const z = w.open('z');
  settle();
  z.minimized = true; z.minimizedChanged.emit();
  settle();
  w.close(x); w.close(y);
  z.minimized = false; z.minimizedChanged.emit();
  settle();
  tidy(w, [a, m, z], 'restored after its neighbours closed');

  z.desktops = [w.at(1)]; z.desktopsChanged.emit();
  settle();
  tidy(w, [a, m], 'z sent to another desktop');
  z.desktops = [w.at(0)]; z.desktopsChanged.emit();
  settle();
  tidy(w, [a, m, z], 'z back');
}

async function adoption(api) {
  const spec = (cls, extra) => ({ cls, minSize: { w: 200, h: 150 }, ...extra });
  const w = await createWorld(process.argv, { api, existing: [spec('A'), spec('B', { active: true }), spec('C')] });
  w.settle();
  const [A, B, C] = w.wins;
  assert.ok(same(A._g, { x: 8, y: 40, width: 788, height: 952 }), 'A takes the left half: ' + show(A));
  assert.ok(same(B._g, { x: 804, y: 40, width: 788, height: 472 }), 'B the top right: ' + show(B));
  assert.ok(same(C._g, { x: 804, y: 520, width: 788, height: 472 }), 'C below B: ' + show(C));
  tidy(w, [A, B, C], 'adopted at load');
}

for (const api of ['windows', 'windowList']) {
  await lifecycle(api);
  await stateChanges(api);
  await adoption(api);
}
console.log('OK sim');
