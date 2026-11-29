// A window crosses to the neighbouring workspace only at the strip edge (Super+Shift+direction), or
// at once by the workspace shortcuts; either way the source reflows and the destination splits.
import assert from 'node:assert';
import { createWorld, anyOverlap, assertNoHole, show, same } from './harness/fake-kwin.mjs';

const GAP = 12;
const FULL = { x: 8, y: 40, width: 1584, height: 952 };
const LEFT = { x: 8, y: 40, width: 788, height: 952 };
const RIGHT = { x: 804, y: 40, width: 788, height: 952 };
const world = () => createWorld(process.argv, { dynamic: true, announceDesktop: true, sweep: 'now' });

{
  const W = await world();
  const { P, ws, desks, focus, deskOf } = W;
  const a = W.open('a'), b = W.open('b');
  assert.equal(desks.length, 1, 'no empty workspace waits at either end');

  focus(a);
  P.action('window-left');
  assert.equal(desks.length, 2, 'a workspace was created to the left');
  assert.equal(deskOf(a), desks[0].id, 'a is on the new workspace');
  assert.notEqual(deskOf(b), deskOf(a), 'b stayed behind');
  assert.equal(ws.currentDesktop, desks[0], 'the view followed the window');
  assert.ok(same(a._g, FULL), 'a is alone and fills its workspace: ' + show(a));

  P.action('window-left');
  assert.equal(desks.length, 2, 'alone at the edge: no extra workspace');
  assert.equal(deskOf(a), desks[0].id, 'a stayed where it was');

  W.close(b);
  assert.equal(desks.length, 1, 'the emptied workspace is gone');
  ws.createDesktop(desks.length);
  ws.currentDesktop = desks[desks.length - 1];
  const d = W.open('d'), e = W.open('e');
  assert.ok(d._g.x < e._g.x, 'd left of e: ' + show([d, e]));
  focus(e);
  P.action('window-left');
  P.action('window-left');
  console.log('crossing left:', show([a, e]));
  assert.equal(deskOf(e), deskOf(a), 'e joined a');
  assert.ok(same(a._g, LEFT) && same(e._g, RIGHT), 'crossing left lands on the right side: ' + show([a, e]));

  focus(e);
  P.action('window-right');
  console.log('crossing right:', show([d, e]));
  assert.equal(deskOf(e), deskOf(d), 'e joined d');
  assert.ok(same(e._g, LEFT) && same(d._g, RIGHT), 'crossing right lands on the left side: ' + show([d, e]));
}

{
  const W = await world();
  const { P, ws, desks, focus, deskOf, area } = W;
  const a = W.open('a'), b = W.open('b'), c = W.open('c');
  focus(c);
  P.action('workspace-right');
  W.settle();
  console.log('c by shortcut:', show([a, b]), '|', show(c));
  assert.equal(desks.length, 2, 'the shortcut made a workspace to the right');
  assert.equal(deskOf(c), desks[1].id, 'c is on it');
  assert.equal(ws.currentDesktop, desks[1], 'the view followed');
  assert.equal(ws.activeWindow, c, 'c keeps the focus');
  assert.ok(same(c._g, FULL), 'c fills its workspace: ' + show(c));
  assert.equal(anyOverlap([a, b]), null, 'the source reflows without overlap: ' + show([a, b]));
  assertNoHole([a, b], area, GAP, [], 'the source reflows without a hole');

  P.action('workspace-right');
  assert.equal(desks.length, 2, 'a window alone on the last workspace makes no new one');
  assert.equal(deskOf(c), desks[1].id, 'and stays');

  const d = W.open('d');
  focus(d);
  P.action('workspace-right');
  W.settle();
  assert.equal(desks.length, 3, 'a second window pushed past the end makes another workspace');
  assert.equal(deskOf(d), desks[2].id, 'd is on it');
  assert.ok(same(c._g, FULL), 'c fills its workspace again: ' + show(c));

  P.action('workspace-left');
  W.settle();
  console.log('d back:', show([c, d]));
  assert.equal(deskOf(d), deskOf(c), 'd is back with c');
  assert.equal(ws.currentDesktop.id, deskOf(c), 'the view followed');
  assert.ok(same(c._g, LEFT) && same(d._g, RIGHT), 'the destination splits in halves: ' + show([c, d]));
}

console.log('OK sim5');
