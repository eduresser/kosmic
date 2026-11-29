// A fake KWin for the tiler: one generic Qt client, a workspace, the main.qml surface, and the oracles
// the sims share. Not a sim itself: tools/test.sh only globs tests/*.test.mjs.
import assert from 'node:assert';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

let now = 0;
Date.now = () => now;
globalThis.Qt = { rect: (x, y, width, height) => ({ x, y, width, height }) };

export const sig = () => {
    const h = [];
    return { connect: (f) => h.push(f), emit: (...a) => h.forEach((f) => f(...a)) };
};
export const advance = (ms) => { now += ms; };

// A bare relative path is a package specifier to import(), so the README's command needs a file URL.
export const moduleUrl = (file) => pathToFileURL(path.resolve(file)).href;

const r = Math.round;
export const fmt = (g) => `${r(g.x)},${r(g.y)} ${r(g.width)}x${r(g.height)}`;
export const show = (w) => (Array.isArray(w) ? w.map(show).join('  ') : `${w.resourceClass}[${fmt(w._g)}]`);
export const same = (a, b) => a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;

export function overlap(a, b, tol = 1) {
    const A = a._g, B = b._g;
    return Math.min(A.x + A.width, B.x + B.width) - Math.max(A.x, B.x) > tol &&
        Math.min(A.y + A.height, B.y + B.height) - Math.max(A.y, B.y) > tol;
}
export function anyOverlap(list, tol = 1) {
    for (let i = 0; i < list.length; i++) {
        for (let j = i + 1; j < list.length; j++) if (overlap(list[i], list[j], tol)) return [i, j];
    }
    return null;
}

// Samples the area on a grid; a point counts as covered within `gap` of a window or an extra rect (a tab bar).
export function holes(wins, area, gap, extra = [], { step = 24, offset = 6 } = {}) {
    const rects = wins.map((w) => w._g).concat(extra);
    const out = [];
    for (let y = area.y + offset; y < area.y + area.height; y += step) {
        for (let x = area.x + offset; x < area.x + area.width; x += step) {
            const hit = rects.some((g) => x >= g.x - gap && x <= g.x + g.width + gap &&
                y >= g.y - gap && y <= g.y + g.height + gap);
            if (!hit) out.push(x + ',' + y);
        }
    }
    return out;
}
export function assertNoHole(wins, area, gap, extra = [], msg = 'the work area has a hole') {
    assert.deepEqual(holes(wins, area, gap, extra), [], msg + ': ' + show(wins));
}

const size = (s, fill) => ({ width: s && s.w != null ? s.w : fill, height: s && s.h != null ? s.h : fill });

let worlds = 0;
let ids = 0;

// opts: desktops (count), dynamic (create/remove really change the list), announceDesktop (setting
// currentDesktop emits, as KWin's property does), area, api ('windows' as main.qml sees it, or the JS
// windowList()), settings (kwinrc keys; omitted means no readConfig at all), bars, selection,
// sweep ('manual': slideEnds() finishes the slide; 'now': collected at once), ui (merged last),
// existing (window specs already open when the script loads; `active: true` marks the focused one).
export async function createWorld(argv, opts = {}) {
    const {
        desktops = 1, dynamic = false, announceDesktop = false,
        area = { x: 0, y: 32, width: 1600, height: 968 },
        api = 'windows', settings, bars: wantBars = false, selection = false, sweep: sweepMode, ui: uiExtra = {},
        existing = [],
    } = opts;
    const out = { name: 'o1' };
    let dn = 0;
    const mkDesk = () => ({ id: 'd' + (++dn) });
    const desks = Array.from({ length: desktops }, mkDesk);
    const wins = [];
    const removed = [];
    const logged = [];
    const bars = [];
    const modes = [];
    const mark = { shown: false, rect: null };
    const sweep = { asked: 0 };
    let writes = [];

    const ws = {
        windowAdded: sig(), windowRemoved: sig(), windowActivated: sig(), currentDesktopChanged: sig(),
        desktops: desks, cursorPos: { x: 0, y: 0 }, activeScreen: out,
        clientArea: () => ({ ...area }),
        createDesktop(pos) { if (dynamic) desks.splice(pos, 0, mkDesk()); },
        removeDesktop(d) {
            const i = desks.indexOf(d);
            if (dynamic && i >= 0) { desks.splice(i, 1); removed.push(d.id); }
        },
        showOutline() {}, hideOutline() {},
        stackingOrder: [],
        raiseWindow(w) { const o = ws.stackingOrder; if (o.includes(w)) o.splice(o.indexOf(w), 1); o.push(w); },
    };
    // Activation raises, as KWin does by default.
    let active = null;
    Object.defineProperty(ws, 'activeWindow', {
        get: () => active,
        set(w) { active = w; if (w) ws.raiseWindow(w); },
    });
    if (announceDesktop) {
        let cur = desks[0];
        Object.defineProperty(ws, 'currentDesktop', {
            get: () => cur,
            set(d) { if (d !== cur) { cur = d; ws.currentDesktopChanged.emit(); } },
        });
    } else {
        ws.currentDesktop = desks[0];
    }
    if (api === 'windowList') ws.windowList = () => wins.slice();
    else Object.defineProperty(ws, 'windows', { get: () => wins.slice() });

    const kw = { MaximizeArea: 1 };
    if (settings) kw.readConfig = (k, d) => (k in settings ? settings[k] : d);

    const ui = {
        activeMode: '', enforceTimer: { restart() {} },
        osd() {}, modeOsd(m) { modes.push(m); }, publishTiling() {},
    };
    if (wantBars) {
        ui.newBar = () => {
            const o = {
                visible: false, destroyed: false, id: -1, rect: null, tabs: [], active: -1,
                apply(id, rect, tabs, active) { Object.assign(o, { id, rect, tabs, active, visible: true }); },
                destroy() { o.destroyed = true; o.visible = false; },
            };
            bars.push(o);
            return o;
        };
    }
    if (selection) {
        ui.showSelection = (x, y, w, h) => { mark.shown = true; mark.rect = { x, y, w, h }; return true; };
        ui.hideSelection = () => { mark.shown = false; };
    }
    if (sweepMode === 'manual') ui.sweepWhenIdle = () => { sweep.asked++; };
    if (sweepMode === 'now') ui.sweepWhenIdle = () => P.sweepWorkspaces();
    Object.assign(ui, uiExtra);

    // A generic Qt client. min/max/fixed are {w, h}: min is a floor it never declares (learned from
    // overflow), minSize is declared and honoured, fixed declares min == max. cell: lands that many
    // pixels short in height. scale: snaps what it lands on to that device pixel grid (fractional scaling).
    // Setting `deaf` makes it ignore configures (still recorded).
    function win(spec = {}) {
        const s = typeof spec === 'string' ? { cls: spec } : spec;
        const {
            cls = 'app', caption = cls, min, max, minSize, fixed, cell = 0, scale, desk = ws.currentDesktop,
            geo = { x: 100, y: 100, width: 500, height: 400 }, ...rest
        } = s;
        const w = {
            internalId: 'w' + (++ids), resourceClass: cls, caption, normalWindow: true, transient: false,
            dialog: false, specialWindow: false, skipPager: false, onAllDesktops: false, icon: null,
            noBorder: false, opacity: 1, closed: false, deaf: false, desktops: [desk], output: out, moveable: true,
            resizeable: true, minimized: false, fullScreen: false, move: false, resize: false,
            maximizeMode: 0, tile: null,
            minSize: size(fixed || minSize, 0), floor: size(min, 0), ceil: size(max, Infinity),
            _g: { ...geo },
            minimizedChanged: sig(), fullScreenChanged: sig(), desktopsChanged: sig(), outputChanged: sig(),
            frameGeometryChanged: sig(), captionChanged: sig(), maximizedChanged: sig(),
            interactiveMoveResizeStarted: sig(), interactiveMoveResizeFinished: sig(),
            interactiveMoveResizeStepped: sig(), moveResizedChanged: sig(),
            setMaximize(v, h) { w.maximizeMode = (v && h) ? 3 : 0; w.maximizedChanged.emit(); },
            closeWindow() { w.closed = true; },
            ...rest,
        };
        if (fixed) w.maxSize = size(fixed, 0);
        Object.defineProperty(w, 'frameGeometry', {
            get: () => w._g,
            set(g) {
                writes.push({ w, g: { x: g.x, y: g.y, width: g.width, height: g.height } });
                if (w.deaf) return;
                const lo = (k) => Math.max(w.floor[k], w.minSize[k]);
                const px = scale ? (v) => Math.round(v * scale) / scale : (v) => v;
                w._g = {
                    x: px(g.x), y: px(g.y),
                    width: px(Math.min(Math.max(g.width, lo('width')), w.ceil.width)),
                    height: px(Math.min(Math.max(g.height - cell, lo('height')), w.ceil.height)),
                };
                w.frameGeometryChanged.emit();
            },
        });
        return w;
    }

    for (const { active, ...spec } of existing) {
        const w = win(spec);
        wins.push(w);
        if (active) ws.activeWindow = w;
    }

    const P = await import(moduleUrl(argv[2]) + '?world=' + (++worlds));
    P.main({ workspace: ws, kwin: kw }, { root: ui, dbg: (m) => logged.push(String(m)) });

    const world = {
        P, ws, ui, kw, area, desks, wins, removed, logged, bars, modes, mark, sweep, win,
        at: (i) => desks[i],
        deskOf: (w) => w.desktops[0].id,
        onDesk: () => wins.filter((w) => w.desktops[0].id === ws.currentDesktop.id),
        focus(w) { ws.activeWindow = w; ws.windowActivated.emit(w); return w; },
        open(spec) {
            const w = win(spec);
            wins.push(w);
            ws.windowAdded.emit(w);
            return world.focus(w);
        },
        close(w) {
            wins.splice(wins.indexOf(w), 1);
            if (ws.stackingOrder.includes(w)) ws.stackingOrder.splice(ws.stackingOrder.indexOf(w), 1);
            ws.windowRemoved.emit(w);
        },
        // Of `list`, the window KWin draws on top: the last in stacking order.
        onTop: (list) => ws.stackingOrder.filter((w) => list.includes(w)).pop(),
        closeAll() { for (const w of wins.slice()) world.close(w); },
        settle({ n = 6, step = 800 } = {}) { for (let i = 0; i < n; i++) { now += step; P.reconcile(); } },
        // Every geometry write made during fn, as "cls x,y wxh"; [] means it settled.
        count(fn) { return world.requested(fn).map(({ w, g }) => `${w.resourceClass} ${fmt(g)}`); },
        // The same writes as {w, g}, g as requested rather than as landed.
        requested(fn) { writes = []; fn(); return writes; },
        tally(fn) {
            const per = {};
            for (const l of world.count(fn)) { const c = l.split(' ')[0]; per[c] = (per[c] || 0) + 1; }
            return per;
        },
        drop(w, x, y) {
            ws.cursorPos = { x: Math.round(x), y: Math.round(y) };
            world.focus(w);
            w.interactiveMoveResizeStarted.emit();
            w.interactiveMoveResizeFinished.emit();
        },
        liveBar: () => bars.filter((b) => b.visible && !b.destroyed).pop(),
        barRects: () => bars.filter((b) => b.visible && !b.destroyed && b.rect).map((b) => b.rect),
        // KWin emits currentDesktopChanged only after it has seen the property change.
        announce() { ws.currentDesktopChanged.emit(); },
        // A switch KWin made on its own (touchpad swipe, pager), with no action of the script's before it.
        swipeTo(d) {
            ws.currentDesktop = d;
            if (!announceDesktop) ws.currentDesktopChanged.emit();
        },
        slideEnds() {
            assert.ok(sweep.asked > 0, 'a switch asked to be told when the slide ends');
            sweep.asked = 0;
            P.sweepWorkspaces();
        },
        dump() {
            const from = logged.length;
            P.action('dump');
            return logged.slice(from).join('\n').split('\n');
        },
        // The rect the tiler wants for each window by class, before the client clamps it. Read from dump,
        // not from the writes: a rect the window already has is not written again.
        wanted() {
            const out = {};
            for (const l of world.dump()) {
                const m = /^win (\S+) .* want=(-?\d+),(-?\d+) (\d+)x(\d+)/.exec(l);
                if (m) out[m[1]] = { x: +m[2], y: +m[3], width: +m[4], height: +m[5] };
            }
            return out;
        },
        // The slot the tree gives each lone window by class, before any minimum enlarges the request.
        slots() {
            const out = {};
            for (const l of world.dump()) {
                const m = /^\s+(\S+) \[(-?\d+),(-?\d+) (\d+)x(\d+)\]$/.exec(l);
                if (m) out[m[1]] = { x: +m[2], y: +m[3], width: +m[4], height: +m[5] };
            }
            return out;
        },
        // An `audit:` line means the tiler found its tree in a state it should never reach and repaired it.
        audit: () => logged.join('\n').split('\n').filter((l) => l.startsWith('audit:')),
    };
    return world;
}
