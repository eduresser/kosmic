// Minimums that cannot all be met: windows may overlap, but the work area is never left with a hole,
// and no window ends up below its own minimum.
import assert from 'node:assert';
let FAKE_T = 0; Date.now = () => FAKE_T;
globalThis.Qt = { rect: (x, y, w, h) => ({ x, y, width: w, height: h }) };
const sig = () => { const h = []; return { connect: (f) => h.push(f), emit: (...a) => h.forEach((f) => f(...a)) }; };
const out = { name: 'o1' };
const desks = [{ id: 'd1' }];
let nid = 0;
let writes = [];
// A client that will not go below minSize, like systemsettings or the widget explorer.
function mkWin(cls, min) {
  const w = {
    internalId: 'w' + (++nid), resourceClass: cls, normalWindow: true, transient: false, dialog: false, specialWindow: false,
    desktops: [desks[0]], output: out, moveable: true, resizeable: true, minimized: false, fullScreen: false,
    move: false, resize: false, skipPager: false, maximizeMode: 0, tile: null,
    minSize: min || { width: 0, height: 0 },
    _g: { x: 100, y: 100, width: 900, height: 700 },
    minimizedChanged: sig(), fullScreenChanged: sig(), desktopsChanged: sig(), outputChanged: sig(), frameGeometryChanged: sig(),
    interactiveMoveResizeStarted: sig(), interactiveMoveResizeFinished: sig(), maximizedChanged: sig(),
    setMaximize(v, h) { w.maximizeMode = (v && h) ? 3 : 0; w.maximizedChanged.emit(); },
  };
  Object.defineProperty(w, 'frameGeometry', {
    get() { return w._g; },
    set(r) {
      writes.push(`${cls} ${Math.round(r.x)},${Math.round(r.y)} ${Math.round(r.width)}x${Math.round(r.height)}`);
      w._g = { x: r.x, y: r.y, width: Math.max(r.width, w.minSize.width), height: Math.max(r.height, w.minSize.height) };
      w.frameGeometryChanged.emit();
    },
  });
  return w;
}
const wins = [];
const ws = {
  windowAdded: sig(), windowRemoved: sig(), windowActivated: sig(), currentDesktopChanged: sig(),
  desktops: desks, currentDesktop: desks[0], activeWindow: null, cursorPos: { x: 0, y: 0 },
  windowList: () => wins.slice(),
  clientArea: () => ({ x: 0, y: 32, width: 1600, height: 968 }),
  createDesktop() {}, removeDesktop() {},
};
const P = await import(process.argv[2]);
P.main({ workspace: ws, kwin: { MaximizeArea: 1 } }, { root: { activeMode: "", enforceTimer: { restart() {} } }, dbg: () => {} });
const open = (c, m) => { const w = mkWin(c, m); wins.push(w); ws.windowAdded.emit(w); ws.activeWindow = w; ws.windowActivated.emit(w); return w; };
const count = (fn) => { writes = []; fn(); return writes; };
const show = (w) => `${w.resourceClass}[${Math.round(w._g.x)},${Math.round(w._g.y)} ${Math.round(w._g.width)}x${Math.round(w._g.height)}]`;


const AREA = { x: 0, y: 32, w: 1600, h: 968 };
const GAP = 12;
const alive = () => wins.filter((w) => w.desktops[0].id === ws.currentDesktop.id);
function holes() {
  const out = [];
  for (let y = AREA.y + 6; y < AREA.y + AREA.h; y += 24) {
    for (let x = 6; x < AREA.w; x += 24) {
      const hit = alive().some((w) => {
        const g = w._g;
        return x >= g.x - GAP && x <= g.x + g.width + GAP && y >= g.y - GAP && y <= g.y + g.height + GAP;
      });
      if (!hit) out.push(x + ',' + y);
    }
  }
  return out;
}
const settle = () => { for (let i = 0; i < 8; i++) { FAKE_T += 1600; P.reconcile(); } };
const closeAll = () => { for (const w of wins.splice(0)) ws.windowRemoved.emit(w); settle(); };

const cases = [
  ['three windows, none fit beside or above another', [1000, 700], 3],
  ['four windows, a 2x2 grid is too tall and too wide', [900, 600], 4],
  ['two windows wider than half and taller than half', [1000, 700], 2],
  ['five narrow-but-tall windows', [500, 800], 5],
];
for (const [name, [mw, mh], n] of cases) {
  const list = [];
  for (let i = 0; i < n; i++) list.push(open('stubborn' + i, { width: mw, height: mh }));
  settle();
  console.log(name + ':', list.map(show).join(' '));
  assert.deepEqual(holes(), [], name + ': the work area must have no hole');
  for (const w of list) {
    assert.ok(w._g.width >= mw && w._g.height >= mh, name + ': ' + show(w) + ' is below its own minimum');
  }
  const idle = count(() => settle());
  assert.deepEqual(idle, [], name + ': must settle');
  for (let k = 0; k < list.length - 1; k++) {
    const gone = list.pop();
    wins.splice(wins.indexOf(gone), 1); ws.windowRemoved.emit(gone);
    settle();
    assert.deepEqual(holes(), [], name + ': hole after closing one, ' + list.map(show).join(' '));
  }
  closeAll();
}
console.log('OK sim37');
