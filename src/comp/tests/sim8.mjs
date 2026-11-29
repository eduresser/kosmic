// A fixed-size window (min == max) is a dialog and floats (cosmic-comp shell/layout/mod.rs is_dialog):
// it is never touched and takes no slot from the tree.
import assert from 'node:assert';
import { createWorld, show } from './harness/fake-kwin.mjs';

const w = await createWorld(process.argv);
const tiled = w.open('tiled');
const geo = { x: 100, y: 100, width: 900, height: 700 };
const fixed = w.open({ cls: 'fixed', fixed: { w: 600, h: 400 }, geo });
w.settle({ n: 3, step: 1600 });
console.log('fixed-size:', show(fixed), ' tiled:', show(tiled));
assert.deepEqual(fixed._g, geo, 'a fixed-size window is never touched');
assert.equal(tiled._g.width, 1584, 'and takes no slot from the tree');
console.log('OK sim8');
