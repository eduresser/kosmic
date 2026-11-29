// Vertical workspaces (desktop grid 1xN): down and up leave the layout for the neighbouring workspace, left and
// right do not, and a step a minimum cannot fit is skipped only along the way out.
// A window with a minimum width must still be movable right: steps its minimum cannot fit are skipped
// (cosmic-comp has none and would take each one), down to the neighbouring workspace.
import assert from 'node:assert';
// Super+Shift+direction: rearrange inside the tree, cross to the neighbouring workspace only at the edge.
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
  get desktopGridSize() { return { width: 1, height: desks.length }; },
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


const keeper = open('keeper');
desks.push(mkDesk());
keeper.desktops = [desks[1]];
keeper.desktopsChanged.emit();
ws.activeWindow = null;
const MIN = { width: 700, height: 300 };
const tick = () => { for (let i = 0; i < 6; i++) { FAKE_T += 1600; P.reconcile(); } };
const a = open('b1', MIN), b = open('b2', MIN), c = open('b3', MIN);
tick();
focus(c);
const before = show([a, b, c]);

P.action('window-right'); tick();
console.log('1 right is no exit here:', show([a, b, c]), 'desks', desks.length);
assert.equal(desks.length, 2, 'right does not make a workspace in a vertical strip');
assert.equal(deskOf(c), deskOf(a), 'and c stays where it was');

P.action('window-down'); tick();
assert.equal(deskOf(c), deskOf(a), 'the first down is still a step inside the layout');
P.action('window-down'); tick();
console.log('2 down is the exit:', show([a, b, c]), 'desks', desks.length);
assert.equal(deskOf(c), desks[1].id, 'c went to the workspace below');
assert.notEqual(deskOf(c), deskOf(a), 'and left the one it was on');
assert.equal(deskOf(b), deskOf(a), 'and nobody else did');
console.log('OK sim39');
