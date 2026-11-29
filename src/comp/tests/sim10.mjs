// Closing windows out of a stack in any order: what is left is laid out again.
import assert from 'node:assert';
import { createWorld, same, show } from './harness/fake-kwin.mjs';

const W = await createWorld(process.argv, { api: 'windowList', bars: true });
const { wins, focus, close } = W;
const g = (w) => w._g;
const settle = () => W.settle({ n: 4 });
function perms(a) { if (a.length <= 1) return [a]; const o = []; a.forEach((x, i) => perms([...a.slice(0, i), ...a.slice(i + 1)]).forEach((p) => o.push([x, ...p]))); return o; }
const BAR = 28;
const FULL = { x: 8, y: 40, width: 1584, height: 952 };
// A stack of one is still a stack (CosmicStack holds a list), so its last window keeps the bar's strip.
const FULL_STACKED = { x: FULL.x, y: FULL.y + BAR, width: FULL.width, height: FULL.height - BAR };

// Super+S cannot merge (ToggleStacking :2132 only makes a stack of one), so stacks are built by dropping.
const dropOn = (w, t) => W.drop(w, g(t).x + g(t).width / 2, g(t).y + g(t).height / 2);

let lone = 0;
for (const n of [2, 3, 4]) for (const merged of [2, 3, 4].filter((m) => m <= n)) {
  for (const order of perms([...Array(n).keys()])) {
    W.closeAll();
    const list = [];
    for (let i = 0; i < n; i++) list.push(W.open('w' + i));
    for (let i = 1; i < merged; i++) dropOn(list[i], list[0]);
    settle();
    for (const i of order) {
      if (wins.indexOf(list[i]) < 0) continue;
      focus(list[i]);
      close(list[i]);
      settle();
      if (wins.length !== 1) continue;
      lone++;
      const wasStacked = list.indexOf(wins[0]) < merged;
      const want = wasStacked ? FULL_STACKED : FULL;
      assert.ok(same(g(wins[0]), want),
        `n=${n} merged=${merged} order=${order}: the last window should fill the work area, got ${show(wins)}`);
      assert.equal(!!wins[0].noBorder, wasStacked,
        `n=${n} merged=${merged} order=${order}: only a window still in a stack gives up its decoration`);
    }
  }
}
assert.ok(lone >= 80, 'the matrix should end with one window many times over, got ' + lone);
console.log(`sim10 ok (${lone} close orders)`);
