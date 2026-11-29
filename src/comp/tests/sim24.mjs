// Mirrors cosmic-comp toggle_stacking :2132 and CosmicStack::handle_move (element/stack.rs :432).
// A stack is a leaf, like upstream CosmicStack: only dissolving or ejecting may change the tree shape.
import assert from 'node:assert';
import { treeKit } from './harness/core-tree.mjs';

const { core, sum, mk, checkTree } = await treeKit(process.argv);
const {
    VERTICAL, LEFT, RIGHT, UP, DOWN,
    newGroup, addWindow, isMapped, isGroup,
    node, appendChild, preOrder, measure, indexIn,
    isStack, convertToStack, stackAdd, stackSetActive,
    handleStackMove, STACK_HANDLED, STACK_MOVE_OUT, STACK_DEFAULT,
    toggleStacking, moveCurrentNode, MOVE_DONE,
} = core;

const AREA = { x: 0, y: 0, w: 2000, h: 1000 };
const GAPS = { outer: 8, inner: 8 };

function stackOf(refs) {
    const n = mk(refs[0]);
    convertToStack(n.data);
    stackAdd(n.data, refs.slice(1), null);
    return n;
}

// A measured row of the given leaves, grown the way the tiler grows it.
function rowOf(...leaves) {
    const root = node(newGroup(VERTICAL, { ...AREA }));
    leaves.forEach((leaf, i) => {
        if (i >= 2) addWindow(root.data, i);
        appendChild(root, leaf);
    });
    measure(root, AREA, GAPS);
    return root;
}

{
    const n = stackOf(['a', 'b', 'c']);
    assert.strictEqual(n.data.ref, 'a');
    stackSetActive(n.data, 2);
    assert.strictEqual(n.data.ref, 'c', 'ref follows the active index');

    stackSetActive(n.data, 99);
    assert.strictEqual(n.data.active, 2, 'an out-of-range index is clamped, not stored');
    assert.strictEqual(n.data.ref, 'c');
}

{
    const n = stackOf(['a', 'b']);
    stackAdd(n.data, 'c', null);
    assert.deepStrictEqual(n.data.windows, ['a', 'b', 'c'], 'null appends');
    stackAdd(n.data, 'z', 0);
    assert.deepStrictEqual(n.data.windows, ['z', 'a', 'b', 'c'], 'an index inserts');
    assert.strictEqual(n.data.ref, 'z', 'and the active index still names a real window');
}

{
    const a = mk('a');
    const root = rowOf(a, mk('b'));

    const idxBefore = indexIn(root, a);
    const r = toggleStacking(root, a, AREA);

    assert.strictEqual(r.root, root, 'the root did not move');
    assert.strictEqual(root.children.length, 2, 'no node was added');
    assert.strictEqual(indexIn(root, a), idxBefore, 'and the leaf stayed where it was');
    assert.ok(isStack(a.data), 'the leaf is now a stack');
    assert.deepStrictEqual(a.data.windows, ['a']);
    checkTree(r.root, 'toggle into a stack');
}

{
    const s = stackOf(['a', 'b', 'c', 'd']);
    const root = rowOf(s, mk('other'));

    const r = toggleStacking(root, s, AREA);
    assert.strictEqual(isStack(s.data), false, 'the leaf is a plain window again');
    assert.deepStrictEqual(s.data.windows, ['a'], 'holding the first window');

    const windows = preOrder(r.root).filter((n) => isMapped(n.data)).map((n) => n.data.ref);
    assert.deepStrictEqual(windows.sort(), ['a', 'b', 'c', 'd', 'other'],
        'all four are in the tree, none lost or duplicated');

    const groups = preOrder(r.root).filter((n) => isGroup(n.data));
    for (const g of groups) {
        const leaves = g.children.filter((c) => isMapped(c.data)).map((c) => c.data.ref);
        assert.ok(leaves.length < 4, 'no group holds the whole dissolved stack as one row');
    }

    assert.strictEqual(checkTree(r.root, 'dissolved', { area: AREA, gaps: GAPS }).length, 5, 'every window measures');
}

{
    const only = mk('a');
    convertToStack(only.data);
    const r = toggleStacking(only, only, AREA);
    assert.strictEqual(r.root, only);
    assert.strictEqual(isStack(only.data), false);
    assert.deepStrictEqual(only.data.windows, ['a']);
}

{
    const n = stackOf(['a', 'b', 'c']);
    stackSetActive(n.data, 1);

    const r = handleStackMove(n.data, RIGHT);
    assert.strictEqual(r.result, STACK_HANDLED);
    assert.deepStrictEqual(n.data.windows, ['a', 'c', 'b'],
        'the active window swapped with its neighbour, carrying its place in the tab order');
    assert.strictEqual(n.data.ref, 'b', 'and it is still the active one');
    assert.strictEqual(n.data.active, 2);
}

{
    const n = stackOf(['a', 'b', 'c']);
    stackSetActive(n.data, 1);
    handleStackMove(n.data, LEFT);
    assert.deepStrictEqual(n.data.windows, ['b', 'a', 'c']);
    assert.strictEqual(n.data.ref, 'b');
}

{
    for (const dir of [UP, DOWN]) {
        const n = stackOf(['a', 'b', 'c']);
        stackSetActive(n.data, 1);
        const r = handleStackMove(n.data, dir);
        assert.strictEqual(r.result, STACK_MOVE_OUT, `${dir} ejects rather than tabbing`);
        assert.strictEqual(r.ref, 'b');
        assert.deepStrictEqual(n.data.windows, ['a', 'c']);
        assert.strictEqual(n.data.ref, 'c', 'the index stayed, so the next window along is active');
    }
}

{
    const n = stackOf(['a', 'b']);
    stackSetActive(n.data, 0);
    const r = handleStackMove(n.data, LEFT);
    assert.strictEqual(r.result, STACK_MOVE_OUT, 'nothing to the left inside the stack');
    assert.strictEqual(r.ref, 'a');
    assert.deepStrictEqual(n.data.windows, ['b']);
    assert.strictEqual(n.data.ref, 'b', 'the survivor became active');
}

{
    const n = stackOf(['a', 'b', 'c']);
    stackSetActive(n.data, 2);
    handleStackMove(n.data, RIGHT);
    assert.deepStrictEqual(n.data.windows, ['a', 'b']);
    assert.strictEqual(n.data.ref, 'b', 'stepped back to the new last window');
}
{
    const n = stackOf(['a', 'b', 'c']);
    stackSetActive(n.data, 0);
    handleStackMove(n.data, UP);
    assert.deepStrictEqual(n.data.windows, ['b', 'c']);
    assert.strictEqual(n.data.ref, 'b', 'the index stayed and now names the next one along');
}

{
    const n = stackOf(['a']);
    for (const dir of [LEFT, RIGHT, UP, DOWN]) {
        assert.strictEqual(handleStackMove(n.data, dir).result, STACK_DEFAULT,
            `a stack of one declines ${dir}`);
        assert.deepStrictEqual(n.data.windows, ['a'], 'and keeps its window');
    }
}

{
    const s = stackOf(['a', 'b']);
    const root = rowOf(s, mk('other'));

    const r = moveCurrentNode(root, s, RIGHT);
    assert.strictEqual(r.result, MOVE_DONE);
    assert.strictEqual(r.root, root, 'the tree is untouched');
    assert.strictEqual(root.children.length, 2);
    assert.deepStrictEqual(s.data.windows, ['b', 'a'], 'the stack reordered itself instead');
}

{
    const s = stackOf(['a', 'b']);
    const root = rowOf(s, mk('other'));
    stackSetActive(s.data, 0);

    const r = moveCurrentNode(root, s, UP);
    assert.strictEqual(r.result, MOVE_DONE);
    assert.deepStrictEqual(s.data.windows, ['b'], 'the window left the stack');
    assert.ok(r.shiftFocus, 'and the caller is told to follow it');
    assert.strictEqual(r.shiftFocus.data.ref, 'a');
    assert.strictEqual(r.shiftFocus.parent.data.orientation, 'horizontal',
        'ejected upwards, so the pair is split by a horizontal line');
    assert.strictEqual(indexIn(r.shiftFocus.parent, r.shiftFocus), 0, 'and it went above');
    checkTree(r.root, 'eject upward');
}

{
    const w = mk('w');
    const s = stackOf(['a', 'b']);
    const root = rowOf(w, s);

    const r = moveCurrentNode(root, w, RIGHT);
    assert.strictEqual(r.result, MOVE_DONE);
    assert.strictEqual(r.shiftFocus, s, 'focus follows the window into the stack');
    assert.deepStrictEqual(s.data.windows, ['w', 'a', 'b'],
        'pushed in from the left, it lands ahead of what was there');
    assert.strictEqual(root.children.length, 1, 'the row lost the window it gave away');
    checkTree(r.root, 'join a stack by moving');
}

{
    const s = stackOf(['a', 'b']);
    const w = mk('w');
    const root = rowOf(s, w);

    moveCurrentNode(root, w, LEFT);
    assert.deepStrictEqual(s.data.windows, ['a', 'b', 'w']);
}

// Upstream prefers a split over joining the stack when the row has more than two children.
{
    const w = mk('w');
    const s = stackOf(['a', 'b']);
    const root = rowOf(w, s, mk('third'));

    const r = moveCurrentNode(root, w, RIGHT);
    assert.deepStrictEqual(s.data.windows, ['a', 'b'], 'the stack was split, not joined');
    checkTree(r.root, 'three siblings prefer a split');
}

{
    const s1 = stackOf(['x']);
    const s2 = stackOf(['a', 'b']);
    const root = rowOf(s1, s2);

    // A stack of one travels as a window but is still a stack, so the join branch skips it.
    const r = moveCurrentNode(root, s1, RIGHT);
    assert.deepStrictEqual(s2.data.windows, ['a', 'b'], 'the target stack is unchanged');
    checkTree(r.root, 'stack does not join a stack');
}

{
    const root = rowOf(mk('w0'), stackOf(['a', 'b', 'c']), mk('w2'));

    assert.strictEqual(sum(root.data.sizes), AREA.w - GAPS.outer * 2,
        'a stack takes exactly one slot, however many windows it holds');
    const { configures } = measure(root, AREA, GAPS);
    assert.strictEqual(configures.length, 3, 'and measures as one window');
}

console.log('sim24 ok');
