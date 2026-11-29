// Shared pieces of the core-only sims, which drive core.mjs directly with no fake KWin.
import assert from 'node:assert';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

// core.mjs is the tiler's sibling, so argv[2] must be the tiler in its own directory.
export const loadCore = (argv) => import(pathToFileURL(path.join(path.dirname(path.resolve(argv[2])), 'core.mjs')).href);

export async function treeKit(argv) {
    const core = await loadCore(argv);
    const { VERTICAL, node, newMapped, newGroup, appendChild, addWindow, preOrder, isGroup, isMapped, dataLen, measure } = core;
    const sum = (a) => a.reduce((x, y) => x + y, 0);
    // geo omitted takes core's INITIAL_GEO; some sims pass a zero rect on purpose, which orients differently.
    const mk = (ref, geo) => node(newMapped(ref, geo));
    const refs = (n) => n.children.map((c) => (isMapped(c.data) ? c.data.ref : '<group>'));

    // `area` set: also measure the tree there and require every window to get a real rect.
    function checkTree(root, label, { area, gaps = { outer: 8, inner: 8 } } = {}) {
        const seen = new Set();
        for (const n of preOrder(root)) {
            assert.ok(!seen.has(n), `${label}: a node appears twice in the tree`);
            seen.add(n);
            for (const c of n.children) assert.strictEqual(c.parent, n, `${label}: a child points at the wrong parent`);
            if (isGroup(n.data)) {
                assert.strictEqual(n.children.length, dataLen(n.data),
                    `${label}: ${n.children.length} children but ${dataLen(n.data)} sizes`);
            }
            if (isMapped(n.data)) {
                assert.strictEqual(n.data.ref, n.data.windows[n.data.active], `${label}: ref does not name the active window`);
            }
        }
        if (!area) return null;
        const { configures } = measure(root, area, gaps);
        for (const c of configures) assert.ok(c.geo.w > 0 && c.geo.h > 0, `${label}: a window measured to nothing`);
        return configures;
    }

    // n windows w0..w(n-1) in one group, grown the way the tiler grows it (addWindow, not a preset vector).
    function row(n, { orientation = VERTICAL, geo = { x: 0, y: 0, w: 2000, h: 1000 }, leafGeo } = {}) {
        const root = node(newGroup(orientation, geo));
        appendChild(root, mk('w0', leafGeo));
        appendChild(root, mk('w1', leafGeo));
        for (let i = 2; i < n; i++) {
            addWindow(root.data, i);
            appendChild(root, mk('w' + i, leafGeo));
        }
        return root;
    }

    return { core, sum, mk, refs, checkTree, row };
}
