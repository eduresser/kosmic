// Unlike upstream Workspaces::ensure_last_empty (src/shell/mod.rs :694), only the active empty workspace
// survives; collection waits for the slide to finish, since removing mid-slide broke the animation.
import assert from 'node:assert';
import { createWorld } from './harness/fake-kwin.mjs';

async function world() {
  const w = await createWorld(process.argv, { dynamic: true, settings: {}, selection: true, bars: true, sweep: 'manual' });
  return Object.assign(w, {
    go(name) { w.P.action(name); w.announce(); w.slideEnds(); },
    // One `space` line per live space, which is the only way to see the map from outside.
    spaceKeys: () => w.dump().filter((l) => l.startsWith('space ')).map((l) => l.slice('space '.length).split(' ')[0]),
  });
}

const w = await world();
const first = w.open('term');
assert.strictEqual(w.desks.length, 1, 'one desktop to start with, and no empty one waiting');

w.go('workspace-next');
assert.strictEqual(w.desks.length, 2, 'walking off the last occupied workspace makes one');
assert.strictEqual(w.ws.currentDesktop, w.at(1), 'and goes to it');

// Walking off the empty one again would mint a workspace per keypress.
w.go('workspace-next');
assert.strictEqual(w.desks.length, 2, 'walking off the empty one makes nothing');
assert.strictEqual(w.ws.currentDesktop, w.at(1), 'and stays put');

const ghost = w.at(1).id;
w.P.action('workspace-prev'); w.announce();
assert.strictEqual(w.ws.currentDesktop, w.at(0), 'walking back goes back');
assert.strictEqual(w.desks.length, 2, 'the empty one is still there while the slide runs');
w.slideEnds();
assert.deepStrictEqual(w.removed, [ghost], 'and gone once it has finished');
assert.strictEqual(w.desks.length, 1, 'leaving the occupied one alone in the list');

w.go('workspace-prev');
assert.strictEqual(w.desks.length, 2, 'walking off the front makes one there');
assert.strictEqual(w.ws.currentDesktop, w.at(0), 'and goes to it');
w.go('workspace-next');
assert.strictEqual(w.desks.length, 1, 'which goes once it is left');
assert.strictEqual(w.at(0), first.desktops[0], 'the occupied one is first again');

w.go('workspace-next');
const middle = w.open('browser');
const middleId = w.ws.currentDesktop.id;
w.go('workspace-next');
const far = w.open('files');
w.go('workspace-prev'); w.go('workspace-prev');
assert.strictEqual(w.desks.length, 3, 'three workspaces');
w.removed.length = 0;
w.close(middle);
assert.strictEqual(w.desks.length, 2, 'emptying the middle workspace removes it');
assert.deepStrictEqual(w.removed, [middleId], 'and removes that one');

w.go('workspace-next');
const standingOn = w.ws.currentDesktop;
w.close(far);
assert.ok(w.desks.includes(standingOn), 'the workspace being stood on is never removed');

// Upstream's last workspace is the empty one past the end; here it is made when asked for.
const l = await world();
const lOnly = l.open('term');
l.go('workspace-last');
assert.strictEqual(l.desks.length, 2, 'going to the last workspace makes the empty one past the end');
assert.strictEqual(l.ws.currentDesktop, l.at(1), 'and goes to it');
l.go('workspace-last');
assert.strictEqual(l.desks.length, 2, 'standing on it, asking again makes nothing');
l.go('workspace-prev');
l.open('editor');
l.ws.activeWindow = lOnly;
l.P.action('workspace-move-last'); l.announce(); l.slideEnds();
assert.strictEqual(lOnly.desktops[0], l.at(1), 'moving a window there takes it to a new workspace');
assert.strictEqual(l.ws.currentDesktop, l.at(1), 'the view follows it');
l.P.action('workspace-move-last'); l.announce(); l.slideEnds();
assert.strictEqual(l.desks.length, 2, 'and moving it again, alone on the last one, makes nothing');

// An empty space with a non-default tiling flag is kept on purpose, so a removed desktop would leave it
// unreachable and never collected.
const v = await world();
const vFirst = v.open('term');
v.go('workspace-next');
const doomed = v.ws.currentDesktop.id;
v.P.action('tiling');                    // it carries a decision now, so it is kept while empty
assert.ok(v.spaceKeys().some((k) => k.endsWith('|' + doomed)),
          'the empty workspace has a space of its own');

v.open('editor');
v.go('workspace-next');
const held = v.open('files');          // and one past it, so it is in the middle
v.go('workspace-prev'); v.go('workspace-prev');   // stand on the first, so the doomed one is neither
for (const win of v.wins.slice()) {
  if (win.desktops[0] && win.desktops[0].id === doomed) v.close(win);
}
assert.ok(!v.desks.some((d) => d.id === doomed), 'the emptied middle workspace is removed');
assert.ok(!v.spaceKeys().some((k) => k.endsWith('|' + doomed)),
          'and its space goes with it');
for (const k of v.spaceKeys()) {
  const id = k.slice(k.lastIndexOf('|') + 1);
  assert.ok(v.desks.some((d) => d.id === id), 'space ' + k + ' names a desktop that is still there');
}
assert.ok(vFirst && held, 'the windows that held the other two are still open');

// The moved window is the only thing holding its workspace, so walking it would mint one per keypress.
const x = await world();
const only = x.open('term');
x.P.action('workspace-right');
assert.strictEqual(x.desks.length, 1, 'moving the only window right mints nothing');
assert.strictEqual(only.desktops[0], x.at(0), 'and leaves it where it was');

// A touchpad swipe is KWin's own and heard only after the switch, so collection waits for the slide to
// end; removing mid-slide collapses the grid the effect is reading.
const g = await world();
g.open('term');
g.go('workspace-next');
const gTwo = g.open('browser'); const gTwoId = g.ws.currentDesktop.id;
g.go('workspace-next');
g.open('files');
g.swipeTo(g.at(1)); g.slideEnds();
g.close(gTwo);
assert.strictEqual(g.desks.length, 3, 'the emptied workspace being stood on stays');
g.swipeTo(g.at(0));
assert.strictEqual(g.sweep.asked, 1, 'the swipe asks to be told when its slide ends');
assert.strictEqual(g.desks.length, 3, 'nothing is removed while the slide runs');
g.close(g.open('editor'));
assert.strictEqual(g.desks.length, 3, 'not even by a window closing mid-slide');
g.slideEnds();
assert.deepStrictEqual(g.removed, [gTwoId], 'once it ends the emptied workspace is gone');
assert.strictEqual(g.desks.length, 2, 'leaving the two that hold windows');

g.ws.createDesktop(g.desks.length);
const swiped = g.at(2);
g.swipeTo(swiped); g.slideEnds();
assert.ok(g.desks.includes(swiped), 'the workspace the swipe made stays while it is stood on');
g.swipeTo(g.at(1)); g.slideEnds();
assert.ok(!g.desks.includes(swiped), 'and goes once the swipe has left it');

// A key pressed mid-slide walks back into the workspace just left, which must not be removed first.
const k = await world();
k.open('term');
k.go('workspace-next');
const kTwo = k.open('browser');
k.go('workspace-next');
k.open('files');
k.swipeTo(k.at(1)); k.slideEnds();
k.close(kTwo);
k.P.action('workspace-prev'); k.announce();
k.P.action('workspace-next'); k.announce();
assert.strictEqual(k.ws.currentDesktop, k.at(1), 'back on the emptied workspace');
k.slideEnds();
assert.strictEqual(k.desks.length, 3, 'which stays, because it is being stood on again');
k.go('workspace-prev');
assert.strictEqual(k.desks.length, 2, 'and goes once it is left for good');

console.log('sim33 ok');
