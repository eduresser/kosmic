// Stacking: several windows sharing one slot of the tree, and the tab bar over it.
import assert from 'node:assert';
import { createWorld, same, show, anyOverlap } from './harness/fake-kwin.mjs';

const W = await createWorld(process.argv, { bars: true });
const { P, ws, focus, close, liveBar } = W;
const open = (cls, minW = 0, minH = 0) => W.open({ cls, caption: cls + ' — title', minSize: { w: minW, h: minH } });
// fx, fy: the drop point as a fraction of target's rect.
const dropOn = (w, target, fx, fy) => W.drop(w, g(target).x + g(target).width * fx, g(target).y + g(target).height * fy);
const g = (w) => w._g;
const settle = () => W.settle();
const BAR = 28;
const FULL = { x: 8, y: 40, width: 1584, height: 952 };
const UNDER_BAR = { x: 8, y: 40 + BAR, width: 1584, height: 952 - BAR };

// 1. Super+S only makes a stack of one (ToggleStacking :2132); a window joins by moving into it
//    (move_current_node :1570).
const a = open('a'), b = open('b');
assert.ok(!same(g(a), g(b)), 'split before stacking');
focus(a); P.action('stack');
console.log('1 stack of one:', show([a, b]));
assert.ok(a.noBorder, 'a stacked window gives up its decoration');
assert.ok(!same(g(a), g(b)), 'a stack of one keeps its own slot, it does not swallow the neighbour');
assert.equal(g(a).y, FULL.y + BAR, 'and starts below its own bar');

focus(b); P.action('window-left');
console.log('1 joined:', show([a, b]));
assert.ok(same(g(a), UNDER_BAR), 'the stack takes the area below the bar: ' + show([a]));
assert.ok(same(g(b), g(a)), 'both members get the same rect');
assert.equal(ws.activeWindow, a, 'the member in front stays in front; the newcomer joins behind it');
assert.ok(a.noBorder && b.noBorder, 'stacked windows give up their decoration');

const bar = liveBar();
assert.ok(bar, 'a bar was created');
assert.deepEqual(bar.rect, { x: FULL.x, y: FULL.y, width: FULL.width, height: BAR }, 'the bar sits on top of the slot');
assert.equal(bar.tabs.length, 2, 'one tab per member');
assert.equal(bar.tabs[0].title, 'a — title', 'tabs carry the window caption');
assert.equal(bar.active, 0, 'the bar marks the window in front');

P.action('stack-next');
assert.equal(ws.activeWindow, b, 'next member is activated');
assert.ok(same(g(a), UNDER_BAR) && same(g(b), UNDER_BAR), 'geometry does not move while cycling');
assert.equal(liveBar().active, 1, 'the bar follows');
P.action('stack-prev');
assert.equal(ws.activeWindow, a, 'prev goes back');

P.tabActivate(bar.id, 1);
assert.equal(ws.activeWindow, b, 'the tab activated its window');
P.tabActivate(bar.id, 0);
assert.equal(ws.activeWindow, a);

const c = open('c');
settle();
console.log('4 split:', show([a, b, c]));
assert.ok(!same(g(c), g(a)), 'c gets a slot of its own');
assert.ok(same(g(a), g(b)), 'the stack still shares one rect');
assert.equal(g(c).y, FULL.y, 'the unstacked window keeps the whole height');
assert.equal(g(a).y, FULL.y + BAR, 'the stacked ones still start below the bar');
assert.equal(liveBar().rect.width, g(a).width, 'the bar shrank with the slot');

dropOn(c, a, 0.5, 0.5);
settle();
console.log('5 drop centre:', show([a, b, c]));
assert.ok(same(g(c), g(a)) && same(g(b), g(a)), 'three members, one slot');
assert.ok(same(g(c), UNDER_BAR), 'the stack took the whole area back');
assert.equal(liveBar().tabs.length, 3);

focus(c);
P.action('window-up');                  // up never moves inside a stack: it ejects (handle_move :432)
settle();
assert.ok(!same(g(c), g(a)), 'c left the stack');
dropOn(c, a, 0.95, 0.5);
settle();
console.log('6 drop edge:', show([a, b, c]));
assert.ok(!same(g(c), g(a)), 'an edge drop splits instead of stacking');
assert.ok(same(g(a), g(b)), 'a and b are still stacked');

const before = { ...g(a) };
focus(a);
close(a);
settle();
console.log('7 close:', show([b, c]));
// Upstream a stack of one is still a stack (CosmicStack holds a list), so b keeps the slot and the bar.
assert.ok(same(g(b), before), 'b inherits the slot a held, unchanged: ' + show([b]));
assert.ok(b.noBorder, 'and is still a stacked window');
assert.equal(liveBar().tabs.length, 1, 'one tab left');

// 1100: a minimum is only learned from an overflow larger than a client's own rounding slack.
const d = open('d', 1100, 0);
dropOn(d, b, 0.5, 0.5);
settle();
const mate = b;
console.log('8 minsize:', show([b, c, d]));
assert.ok(g(d).width >= 1100, 'the stacked slot keeps the min size of its members: ' + show([d]));
assert.ok(same(g(mate), g(d)), 'both members of the stack share it');

const tabbed = liveBar();
assert.deepEqual(tabbed.tabs.map((t) => t.title), ['b — title', 'd — title'], 'b and d share the stack');
assert.equal(tabbed.active, 1, 'd, dropped in, is in front');
P.tabClose(tabbed.id, 0);
assert.ok(b.closed && !d.closed && !c.closed, 'the background tab closed b, and only b');

focus(d); P.action('stack-dissolve');
settle();
console.log('10 dissolve:', show([b, c, d]));
assert.ok(!same(g(d), g(mate)), 'no window shares a rect any more');
assert.ok(!d.noBorder && !mate.noBorder, 'decorations are back');
assert.equal(anyOverlap([b, c, d], 1), null, 'no overlap after dissolve: ' + show([b, c, d]));


// Taking a member out keeps the index, as cosmic-comp does (stack.rs remove_window: active.min(len - 1)):
// the member after the one in front comes forward, and gets focus only if the stack had it.
{
  const titles = () => liveBar().tabs.map((t) => t.title[0]);
  const build = (...extra) => {
    W.closeAll();
    settle();
    const others = extra.map(open);
    const [x, y, z] = [open('x'), open('y'), open('z')];
    dropOn(y, x, 0.5, 0.5);
    dropOn(z, x, 0.5, 0.5);
    settle();
    assert.deepEqual(titles(), ['x', 'y', 'z'], 'one stack of three');
    return [x, y, z, ...others];
  };
  const shows = (front, members, msg) => {
    assert.equal(W.onTop(members), front, msg + ': ' + front.resourceClass + ' is drawn over the other members');
    assert.ok(members.every((m) => same(g(m), g(front))), msg + ': the members still share one rect');
  };
  const takeOut = (w) => { w.desktops = [{ id: 'elsewhere' }]; settle(); };

  let [x, y, z] = build();
  P.tabActivate(liveBar().id, 1);
  takeOut(x);
  assert.ok(W.audit().some((l) => l.includes(x.internalId)), 'the audit took x out');
  assert.deepEqual(titles(), ['y', 'z']);
  assert.equal(liveBar().active, 1, 'a member before the one in front leaves the index alone: z is marked');
  assert.equal(ws.activeWindow, z, 'the stack had focus, so z takes it');
  shows(z, [y, z], 'removing before the front');

  let o;
  [x, y, z, o] = build('o');
  P.tabActivate(liveBar().id, 1);
  focus(o);
  takeOut(x);
  assert.equal(liveBar().active, 1, 'z is marked although the stack is not focused');
  assert.equal(ws.activeWindow, o, 'focus elsewhere stays where it is');
  shows(z, [y, z], 'removing before the front, unfocused');

  [x, y, z] = build();
  P.tabActivate(liveBar().id, 2);
  close(z);
  settle();
  assert.deepEqual(titles(), ['x', 'y']);
  assert.equal(liveBar().active, 1, 'closing the last member while in front falls back to the new last');
  assert.equal(ws.activeWindow, y);
  shows(y, [x, y], 'closing the last member in front');

  [x, y, z] = build();
  P.tabActivate(liveBar().id, 0);
  close(z);
  settle();
  assert.deepEqual(titles(), ['x', 'y']);
  assert.equal(liveBar().active, 0, 'closing a member behind the front keeps x in front');
  shows(x, [x, y], 'closing behind the front');
}
