// A window back from minimize lands in the slot it left, as cosmic-comp's remap_minimized: same group,
// same index, same sizes; beside its old sibling when the group dissolved; as a new window when both are gone.
import assert from 'node:assert';
import { treeKit } from './harness/core-tree.mjs';
import { createWorld, show, same } from './harness/fake-kwin.mjs';

const { core, sum, mk, refs, checkTree, row } = await treeKit(process.argv);
const { slotOf, restoreToSlot, unmapInternal, findMapped, measure, HORIZONTAL } = core;

const AREA = { x: 0, y: 0, w: 2000, h: 1000 };
const GAPS = { outer: 8, inner: 8 };

{
    const root = row(3, { geo: { ...AREA } });
    measure(root, AREA, GAPS);
    root.data.sizes.splice(0, 3, 300, 1184, 500);
    const memo = slotOf(findMapped(root, 'w1'));
    let tree = unmapInternal(root, findMapped(root, 'w1'));
    measure(tree, AREA, GAPS);
    tree = restoreToSlot(tree, mk('w1'), memo);
    assert.ok(tree, 'the group survived, so the slot is there');
    assert.deepStrictEqual(refs(tree), ['w0', 'w1', 'w2'], 'back in the middle');
    assert.deepStrictEqual(tree.data.sizes, [300, 1184, 500], 'with the sizes it left');
    checkTree(tree, 'restored into its group', { area: AREA });
}

{
    const root = row(3, { geo: { ...AREA } });
    measure(root, AREA, GAPS);
    const memo = slotOf(findMapped(root, 'w2'));
    let tree = unmapInternal(root, findMapped(root, 'w2'));
    measure(tree, AREA, GAPS);
    const w3 = mk('w3');
    core.addWindow(tree.data, 0);
    core.insertChild(tree, w3, 0);
    measure(tree, AREA, GAPS);
    tree = restoreToSlot(tree, mk('w2'), memo);
    assert.deepStrictEqual(refs(tree), ['w3', 'w0', 'w2', 'w1'], 'the group changed: index kept, sizes made room');
    assert.strictEqual(sum(tree.data.sizes), AREA.w - 2 * GAPS.outer, 'and still sum to the group');
    checkTree(tree, 'restored into a changed group', { area: AREA });
}

{
    const root = row(2, { orientation: HORIZONTAL, geo: { ...AREA } });
    measure(root, AREA, GAPS);
    root.data.sizes.splice(0, 2, 300, 684);
    const memo = slotOf(findMapped(root, 'w0'));
    let tree = unmapInternal(root, findMapped(root, 'w0'));
    assert.strictEqual(tree.data.ref, 'w1', 'the pair dissolved');
    measure(tree, AREA, GAPS);
    tree = restoreToSlot(tree, mk('w0'), memo);
    assert.strictEqual(tree.data.orientation, HORIZONTAL, 'regrouped along the old axis');
    assert.deepStrictEqual(refs(tree), ['w0', 'w1'], 'on the side it was on');
    const [a, b] = tree.data.sizes;
    assert.ok(Math.abs(a / (a + b) - 300 / 984) < 0.01, 'with the share it had: ' + tree.data.sizes);
    checkTree(tree, 'restored beside its sibling', { area: AREA });
}

{
    const root = row(2, { geo: { ...AREA } });
    measure(root, AREA, GAPS);
    const memo = slotOf(findMapped(root, 'w0'));
    let tree = unmapInternal(root, findMapped(root, 'w0'));
    tree = unmapInternal(tree, findMapped(tree, 'w1'));
    assert.strictEqual(tree, null);
    assert.strictEqual(restoreToSlot(mk('w5'), mk('w0'), memo), null, 'nothing left of the slot: map it as new');
}

{
    const w = await createWorld(process.argv);
    const settle = () => w.settle({ n: 6 });
    const a = w.open('a'), b = w.open('b'), c = w.open('c');
    settle();
    const before = { a: { ...a._g }, b: { ...b._g }, c: { ...c._g } };
    assert.ok(b._g.y < c._g.y, 'b over c: ' + show(b) + ' ' + show(c));

    b.minimized = true; b.minimizedChanged.emit();
    settle();
    w.focus(a);
    b.minimized = false; b.minimizedChanged.emit();
    settle();
    for (const [k, x] of [['a', a], ['b', b], ['c', c]]) {
        assert.ok(same(x._g, before[k]), `${k} where it was: ${show(x)}`);
    }
}
