// Settings come from kwinrc via KWin.readConfig, and a kcfg Bool comes back as the string "false",
// which is truthy: a raw readConfig result used as a condition turns every switch on.
import assert from 'node:assert';
import { createWorld, show } from './harness/fake-kwin.mjs';

// What KWin actually returns: an Int entry comes back as a number, a Bool entry as "true"/"false".
const CONFIG = { GapInner: 40, GapOuter: 20, BarHeight: 60, TabBar: 'false', DropPreview: 'false', Debug: 'false' };
const asked = [];
const settings = new Proxy(CONFIG, { has: (t, k) => { asked.push(k); return k in t; } });
const W = await createWorld(process.argv, { area: { x: 0, y: 0, width: 1600, height: 1000 }, settings, bars: true });
const { P, bars } = W;
const A = W.open('A'), B = W.open('B');
W.focus(A);
const settle = () => W.settle();

settle();
console.log('1 configured gaps:', show([A, B]));
assert.ok(asked.includes('GapOuter') && asked.includes('TabBar'), 'the script asked kwinrc for its settings');

// An outside edge gets outer plus a whole inner gap (inner / 2 only between neighbours): edge 60, seam 40.
// That is why GapOuter defaults to 0.
assert.strictEqual(A._g.x, 60, 'outer plus inner on the left edge');
assert.strictEqual(A._g.y, 60, 'outer plus inner on the top edge');
assert.strictEqual(B._g.x + B._g.width, 1540, 'outer plus inner on the right edge');
assert.strictEqual(B._g.x - (A._g.x + A._g.width), 40, 'inner gap between the two');

// TabBar is the string "false": used raw it would take BarHeight off the stacked slot.
const top = A._g.y, height = A._g.height;
W.focus(A);
P.action('stack');
settle();
console.log('2 stacked, tab bar off:', show([A, B]));
assert.strictEqual(bars.length, 0, 'no tab bar was created');
assert.strictEqual(A._g.y, top, 'the stacked window keeps the top of its slot');
assert.strictEqual(A._g.height, height, 'and the whole height of it: no bar to give 60px to');

console.log('ALL OK 17');
