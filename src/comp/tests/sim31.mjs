// A KWin script cannot expose state (callDBus only goes out), so the tiler pushes it to the /state session
// service for the applet; an empty workspace's space is synthesised from the active output.
import assert from 'node:assert';
import { createWorld, same, show } from './harness/fake-kwin.mjs';

// Stands in for the DBusCall in contents/ui/main.qml; only which calls happen is checked.
const published = [];
const W = await createWorld(process.argv, {
  desktops: 2, settings: {}, bars: true, ui: { publishTiling: (on) => published.push(on) },
});
const { P } = W;
const [d1, d2] = W.desks;
const goTo = (d) => W.swipeTo(d);
const ALONE = { x: 8, y: 40, width: 1584, height: 952 };
const tiled = (w) => same(w._g, ALONE);
const drain = () => published.splice(0, published.length);

// May be lost at login if the service is not up yet, but it must be attempted.
assert.deepStrictEqual(published, [true], 'main() should publish the starting state');
drain();

P.action('publish-state');
assert.deepStrictEqual(published, [true], 'an empty workspace reports the new-workspace default');
drain();

// Regression: `if (!area) return` made the toggle dead on a workspace with no window.
P.action('tiling');
assert.deepStrictEqual(published, [false], 'toggling an empty workspace publishes the new value');
drain();

// layout() drops spaces with no windows; one that carries a decision has to survive.
P.action('publish-state');
assert.deepStrictEqual(published, [false], 'the decision survives the collection of empty spaces');
drain();

const a = W.open('app');
assert.ok(!tiled(a), 'a window opening on a workspace switched to floating should float: ' + show(a));

// Publishing per event would put a D-Bus call on every workspace switch. d2 is empty, so it reports the
// default (true) against d1's false.
drain();
goTo(d2);
assert.deepStrictEqual(published, [true], 'changing to a workspace with a different state publishes');

drain();
goTo(d1);
goTo(d2);
assert.deepStrictEqual(published, [false, true], 'each change in value is published once');
drain();
goTo(d2);
assert.deepStrictEqual(published, [], 'a change that does not move the value publishes nothing');

// The applet calls publish-state right before reading as a liveness check (stale values expire), so it
// must answer even when the gate is shut.
drain();
P.action('publish-state');
assert.deepStrictEqual(published, [true], 'a forced publish answers even when nothing changed');
drain();
P.action('publish-state');
assert.deepStrictEqual(published, [true], 'and answers again, every time it is asked');

// An empty d2 reports the new-workspace default, so changing that default has to republish.
drain();
P.action('new-workspace-floating');
assert.deepStrictEqual(published, [false], 'changing the new-workspace default republishes');
drain();
P.action('new-workspace-floating');
assert.deepStrictEqual(published, [], 'setting it to what it already is publishes nothing');

// d1 has a space of its own, so its answer must not come from the (now floating) default.
drain();
goTo(d1);
assert.deepStrictEqual(published, [], 'd1 is floating and so is the default: no change to report');
P.action('tiling');
assert.deepStrictEqual(published, [true], 'toggling a space with a window in it publishes');
assert.ok(tiled(a), 'and the window takes the whole work area now: ' + show(a));

drain();
P.action('new-workspace-floating');
P.action('publish-state');
assert.deepStrictEqual(published, [true], 'a space that exists outranks the default');
console.log('sim31 ok');
