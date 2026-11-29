// After every action the slots tile the work area with no hole or overlap, and the tree never needs the
// audit to repair it: audit() mends a `sizes` vector out of step with its children before any rect is seen.
import assert from 'node:assert';
import { createWorld, holes, overlap, same, show } from './harness/fake-kwin.mjs';

const w = await createWorld(process.argv, { dynamic: true, bars: true });
const { P, ws, desks, area, focus, open, close, onDesk } = w;
const INNER = 8;
const DIRS = ['left', 'right', 'up', 'down'];
// reconcile() runs between keystrokes in a real session and adopts, drops and re-measures on its own.
const settle = (n = 2) => w.settle({ n });

// Two windows may share a rect only when they are members of one stack.
function overlapping(list) {
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      if (!same(list[i]._g, list[j]._g) && overlap(list[i], list[j], 2)) return [list[i], list[j]];
    }
  }
  return null;
}

let audited = 0;
function check(where) {
  settle();
  assert.deepEqual(w.audit().slice(audited), [], `${where}: the tree needed repairing`);
  const list = onDesk();
  if (list.length === 0) return;
  assert.deepEqual(holes(list, area, INNER, w.barRects(), { step: 16, offset: 4 }), [],
    `${where}: wallpaper showing through -- ${show(list)}`);
  assert.equal(overlapping(list), null, `${where}: two slots on top of each other -- ${show(list)}`);
  for (const x of list) assert.ok(x._g.width > 0 && x._g.height > 0, `${where}: a window was measured to nothing`);
}
const live = (x) => x.desktops[0].id === ws.currentDesktop.id;

const a = open('a'), b = open('b'), c = open('c'), d = open('d');
check('after opening four');

for (let round = 0; round < 3; round++) {
  for (const x of [a, b, c, d]) {
    for (const dir of DIRS) {
      if (!live(x)) continue;
      focus(x);
      P.action('window-' + dir);
      check(`round ${round}: ${x.resourceClass} window-${dir}`);
    }
  }
}

for (const x of onDesk()) {
  focus(x);
  P.action('focus-out');
  for (const dir of DIRS) {
    if (!live(x)) continue;
    P.action('window-' + dir);
    check(`group selected: ${x.resourceClass} window-${dir}`);
  }
}

// Focus(Out) repeated reaches the root, which has no parent to move it into.
focus(onDesk()[0]);
for (let i = 0; i < 5; i++) P.action('focus-out');
for (const dir of DIRS) { P.action('window-' + dir); check(`root selected: window-${dir}`); }

focus(onDesk()[0]);
for (const act of ['orientation', 'stack', 'window-right', 'orientation', 'window-up',
                   'stack-dissolve', 'window-left', 'orientation', 'window-down']) {
  P.action(act);
  check('mixed: ' + act);
}

// Three siblings are needed to reach the split, descend and join arms of move_current_node.
open('e'); open('f');
check('after opening six');

const ACTIONS = ['window-left', 'window-right', 'window-up', 'window-down',
                 'swap-window', 'focus-left', 'focus-right', 'focus-up', 'focus-down',
                 'swap-window', 'focus-out', 'focus-in', 'orientation', 'stack', 'stack-dissolve'];
let step = 0;
for (let round = 0; round < 4; round++) {
  for (const x of w.wins.slice()) {
    if (!live(x)) continue;
    focus(x);
    for (const act of ACTIONS) {
      if (!live(x)) break;
      P.action(act);
      check(`sweep ${++step}: ${x.resourceClass} ${act}`);
    }
  }
}

for (const x of onDesk().slice(0, 3)) {
  focus(x);
  close(x);
  check('after closing ' + x.resourceClass);
}

// A dropped windowRemoved/desktopsChanged leaves a leaf that is measured but never written: a hole.
// Simulated by changing the world without emitting anything; here the audit repairing it is the point.
{
  const gone = onDesk()[0];
  w.wins.splice(w.wins.indexOf(gone), 1);
  settle(3);
  audited = w.audit().length;
  check('after a windowRemoved that never arrived');
  assert.ok(!onDesk().includes(gone), 'the window is out of the layout');
}
{
  const list = onDesk();
  assert.ok(list.length >= 2, 'need two windows for this one: ' + show(list));
  const strayed = list[0];
  const other = { id: 'stray' };
  desks.push(other);
  strayed.desktops = [other];
  settle(3);
  audited = w.audit().length;
  check('after a desktopsChanged that never arrived');
  const here = onDesk();
  assert.ok(!here.includes(strayed), 'the strayed window is off this desktop: ' + show(here));
  assert.ok(here.length > 0, 'and the rest of the layout survived');
}

// move_current_node's stack arm: a window walking into a neighbouring stack from a group of two.
{
  w.closeAll();
  ws.currentDesktop = desks[0];
  const p = open('p'), q = open('q');
  focus(p);
  P.action('stack');
  check('a stack of one');
  focus(q);
  P.action('window-left');
  check('joining the stack');
  assert.ok(same(p._g, q._g), 'q joined p in its stack: ' + show(onDesk()));
}

// MoveFurther falls back to the neighbouring workspace, which only makes sense for a window; a selected
// group must stay put rather than be scattered across workspaces.
{
  w.closeAll();
  ws.currentDesktop = desks[0];
  const p = open('p'), q = open('q');
  settle();
  focus(p);
  for (let i = 0; i < 5; i++) P.action('focus-out');
  const before = desks.length;
  const home = p.desktops[0].id;
  for (const dir of DIRS) P.action('window-' + dir);
  assert.equal(desks.length, before, 'no workspace was created for a selected group');
  assert.equal(p.desktops[0].id, home, 'the window stayed on its workspace: ' + show(onDesk()));
  assert.equal(q.desktops[0].id, home, 'and so did its neighbour');
  check('group at the root, every direction');
  for (let i = 0; i < 5; i++) P.action('focus-in');
  P.action('window-left');
  assert.ok(desks.length > before || p.desktops[0].id !== home,
    'with a window selected again, left at the edge still crosses: ' + show(onDesk()));
}

console.log('sim27 ok');
