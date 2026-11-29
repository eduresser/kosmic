// Three windows side by side before the third leaves: as cosmic-comp, the press that takes a window out of
// its nested group and evens the columns is a step of its own; at the edge the window first takes half the strip.
// When the minimums leave no room for three and it already has half, it goes straight to the next workspace.
import assert from 'node:assert';
let FAKE_T = 0; Date.now = () => FAKE_T;
globalThis.Qt = { rect: (x, y, w, h) => ({ x, y, width: w, height: h }) };
const sig = () => { const h = []; return { connect: (f) => h.push(f), emit: (...a) => h.forEach((f) => f(...a)) }; };
const out = { name: 'o1' };
let dn = 0;
const mkDesk = () => ({ id: 'd' + (++dn) });
const desks = [mkDesk()];
let nid = 0;
function mkWin(cls, min) {
  const w = {
    internalId: 'w' + (++nid), resourceClass: cls, normalWindow: true, transient: false, dialog: false, specialWindow: false,
    desktops: [ws.currentDesktop], output: out, moveable: true, resizeable: true, minimized: false, fullScreen: false, move: false, resize: false,
    skipPager: false, maximizeMode: 0, tile: null, minSize: min || { width: 0, height: 0 },
    _g: { x: 100, y: 100, width: 500, height: 400 },
    minimizedChanged: sig(), fullScreenChanged: sig(), desktopsChanged: sig(), outputChanged: sig(), frameGeometryChanged: sig(),
    interactiveMoveResizeStarted: sig(), interactiveMoveResizeFinished: sig(), maximizedChanged: sig(),
    setMaximize(v, h) { w.maximizeMode = (v && h) ? 3 : 0; w.maximizedChanged.emit(); },
  };
  Object.defineProperty(w, 'frameGeometry', {
    get() { return w._g; },
    set(r) { w._g = { x: r.x, y: r.y, width: Math.max(r.width, w.minSize.width), height: Math.max(r.height, w.minSize.height) }; w.frameGeometryChanged.emit(); },
  });
  return w;
}
const wins = [];
const ws = {
  windowAdded: sig(), windowRemoved: sig(), windowActivated: sig(), currentDesktopChanged: sig(),
  desktops: desks, activeWindow: null, cursorPos: { x: 0, y: 0 },
  // A property that announces itself, as KWin's does, so the policy hears every switch.
  _cur: desks[0],
  get currentDesktop() { return this._cur; },
  set currentDesktop(d) { if (d !== this._cur) { this._cur = d; this.currentDesktopChanged.emit(); } },
  windowList: () => wins.slice(),
  clientArea: () => ({ x: 0, y: 32, width: 1600, height: 968 }),
  createDesktop(pos) { desks.splice(pos, 0, mkDesk()); },
  removeDesktop(d) { const i = desks.indexOf(d); if (i >= 0) desks.splice(i, 1); },
};
const kw = { MaximizeArea: 1 };
// No slide to wait for: the list is collected as soon as a switch asks.
const ui = { activeMode: "", enforceTimer: { restart() {} }, sweepWhenIdle: () => P.sweepWorkspaces() };
const P = await import(process.argv[2]);
P.main({ workspace: ws, kwin: kw }, { root: ui, dbg: () => {} });

function open(cls, min) {
  const w = mkWin(cls, min); wins.push(w);
  ws.windowAdded.emit(w);
  ws.activeWindow = w; ws.windowActivated.emit(w);
  return w;
}
const focus = (w) => { ws.activeWindow = w; ws.windowActivated.emit(w); };
const show = (list) => list.map((w) => `${w.resourceClass}[${Math.round(w._g.x)},${Math.round(w._g.y)} ${Math.round(w._g.width)}x${Math.round(w._g.height)}]`).join('  ');
const deskOf = (w) => w.desktops[0].id;


const tick = () => { for (let i = 0; i < 6; i++) { FAKE_T += 1600; P.reconcile(); } };
const a = open('t1'), b = open('t2'), c = open('t3');
tick();
focus(c);
P.action('window-right'); tick();
console.log('1', show([a, b, c]));
assert.ok(a._g.x < b._g.x && b._g.x < c._g.x && deskOf(c) === deskOf(a), '1 three columns: ' + show([a, b, c]));
assert.ok(c._g.width < a._g.width, '1 c and b still split what was b\'s slot');
P.action('window-right'); tick();
console.log('2', show([a, b, c]));
const ws3 = [a, b, c].map((w) => w._g.width);
assert.ok(Math.max(...ws3) - Math.min(...ws3) <= 4 && deskOf(c) === deskOf(a), '2 the next press evens the three columns: ' + show([a, b, c]));
P.action('window-right'); tick();
console.log('3', show([a, b, c]));
assert.ok(Math.abs(c._g.width - 2 * a._g.width) <= 20 && Math.abs(a._g.width - b._g.width) <= 4 && deskOf(c) === deskOf(a),
  '3 at the edge, c takes half the strip, as when it comes back from the next workspace: ' + show([a, b, c]));
P.action('window-right'); tick();
assert.notEqual(deskOf(c), deskOf(a), '4 only then does c leave for the next workspace');

for (const w of wins.splice(0)) ws.windowRemoved.emit(w);
tick();
const MIN = { width: 700, height: 80 };
const x = open('wide1', MIN), y = open('wide2', MIN), z = open('wide3', MIN);
tick();
focus(z);
P.action('window-right'); tick();
console.log('5', show([x, y, z]));
assert.notEqual(deskOf(z), deskOf(x), '5 three 700px columns do not fit and z already has half: it leaves on the first press');
assert.equal(deskOf(y), deskOf(x), '5 and nobody else does');
console.log('OK sim40');
