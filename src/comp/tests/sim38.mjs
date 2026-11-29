// Up and down have no workspace to fall back on (horizontal strip). Settings (930x650, as measured) beside
// three browsers (500x80): a step that fits is taken, as cosmic-comp would; one the minimums cannot fit
// changes nothing, rather than being turned on its side (down coming out as right) or dropped from the layout.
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
  clientArea: () => ({ x: 0, y: 27, width: 1707, height: 1040 }),
  createDesktop() {}, removeDesktop() {},
};
const P = await import(process.argv[2]);
P.main({ workspace: ws, kwin: { MaximizeArea: 1 } }, { root: { activeMode: "", enforceTimer: { restart() {} } }, dbg: () => {} });
const open = (c, m) => { const w = mkWin(c, m); wins.push(w); ws.windowAdded.emit(w); ws.activeWindow = w; ws.windowActivated.emit(w); return w; };
const count = (fn) => { writes = []; fn(); return writes; };
const show = (w) => `${w.resourceClass}[${Math.round(w._g.x)},${Math.round(w._g.y)} ${Math.round(w._g.width)}x${Math.round(w._g.height)}]`;



const tick = () => { for (let i = 0; i < 8; i++) { FAKE_T += 1600; P.reconcile(); } };
const focus = (w) => { ws.activeWindow = w; ws.windowActivated.emit(w); };
const b1 = open('brave1', { width: 500, height: 80 }), b2 = open('brave2', { width: 500, height: 80 }), b3 = open('brave3', { width: 500, height: 80 });
tick();
const s = open('settings', { width: 930, height: 650 });
tick();
const all = [b1, b2, b3, s];
const snap = () => all.map(show).join(' ');
const press = (dir) => { focus(s); P.action('window-' + dir); const at = snap(); tick(); assert.equal(at, snap(), dir + ': no state that changes on its own afterwards'); };

for (const dir of ['left', 'left', 'left']) press(dir);
assert.ok(s._g.x === 8 && s._g.height > 1000, '1 settings is the full-height left column: ' + snap());

press('up');
console.log('1 up:', snap());
assert.ok(s._g.y === 35 && s._g.width > 1600, 'settings went to the top, full width: ' + snap());
assert.ok([b1, b2, b3].every((w) => w._g.y > s._g.y + s._g.height), 'with the browsers below it');
assert.ok(all.every((w) => w._g.width >= w.minSize.width && w._g.height >= w.minSize.height), 'nobody under its minimum');

const top = snap();
press('up');
assert.equal(snap(), top, '2 up again, at the top, changes nothing');

// 3. taller browsers: back in the column the layout fits, but settings on top of them would not.
for (const w of [b1, b2, b3]) w.minSize = { width: 500, height: 250 };
for (const dir of ['left', 'left', 'left', 'left']) press(dir);
assert.ok(s._g.x === 8 && s._g.height > 1000, '3 settings is the full-height left column again: ' + snap());
const column = snap();
for (const dir of ['up', 'down']) {
  press(dir);
  assert.equal(snap(), column, '3 ' + dir + ' does not fit and changes nothing (down used to come out as right)');
}
console.log('OK sim38');
