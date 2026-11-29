// With one resize chord (COSMIC has two modes) the arrow names the size, not the edge: Right widens,
// Left narrows, Down heightens, Up shortens, wherever the window sits, searching for a seam that gives.
import assert from 'node:assert';
import { createWorld, advance, show as showW } from './harness/fake-kwin.mjs';

const W = await createWorld(process.argv, { dynamic: true, selection: true });
const { P, ws, ui, wins, focus, open } = W;
const g = (w) => w._g;
const show = () => showW(wins);
function reset(n) {
  W.closeAll();
  const made = [];
  for (let i = 0; i < n; i++) made.push(open(String.fromCharCode(97 + i)));
  return made;
}
// Spaced by the 200ms repeat window the mode enforces, since KWin does not throttle shortcuts.
function arrow(dir) { advance(200); P.action('focus-' + dir); }
// Spaced so the arming chord is not read as a keyboard repeat.
function arm() { advance(1000); P.action('resize'); }
// A client minimum is learned only after a layout was written and not obeyed, so floors need this pass.
const settle = (n = 2) => W.settle({ n });

// Regression: the edge-shaped rule inverted the pair for a window after its seam. Doing nothing is allowed
// when there is no seam on the axis; moving the opposite way is not.
{
  const WANT = { left: ['width', -1], right: ['width', 1], up: ['height', -1], down: ['height', 1] };
  const LAYOUTS = {
    'two across': () => { reset(2); },
    'three across': () => { const [a] = reset(2); focus(a); open('c'); },
    'nested': () => { const [, b] = reset(2); focus(b); open('c'); },
    'deep': () => { const [, b] = reset(2); focus(b); const c = open('c'); focus(c); open('d'); },
  };
  const wrong = [], alive = [];
  for (const [name, build] of Object.entries(LAYOUTS)) {
    advance(5000); build(); advance(5000);
    for (const w of wins.slice()) {
      for (const dir of Object.keys(WANT)) {
        const [prop, sign] = WANT[dir];
        focus(w);
        arm();
        const before = g(w)[prop];
        arrow(dir);
        const moved = Math.round(g(w)[prop] - before);
        arm();
        if (moved !== 0 && Math.sign(moved) !== sign) {
          wrong.push(`${name} focus=${w.resourceClass} ${dir} moved ${moved}`);
        }
        if (moved !== 0) alive.push(`${name}/${w.resourceClass}/${dir}`);
      }
    }
  }
  assert.deepEqual(wrong, [], '1 an arrow moved the wrong way');
  assert.ok(alive.length > 30, `1 only ${alive.length} of the presses did anything`);
}

// The trailing seam is tried first and the leading one after, so a neighbour on its minimum does not
// leave the key dead, as was reported.
{
  // a | (b over (c | d)), the shape a live session was dumped in.
  const [, b] = reset(2);
  focus(b);
  const c = open('c');
  focus(c);
  const d = open('d');
  const a = wins[0];
  assert.ok(g(a).x < g(c).x && g(c).x < g(d).x && g(b).y < g(c).y,
    `2 start is a | (b over (c | d)): ${show()}`);

  d.floor.width = Math.round(g(d).width) - 8;
  advance(5000);
  focus(c);
  arm();
  const aWas = Math.round(g(a).width), cWas = Math.round(g(c).width);
  for (let i = 0; i < 5; i++) arrow('right');
  assert.ok(Math.round(g(c).width) > cWas + 20,
    `2 c kept growing after d ran out: ${show()}`);
  assert.ok(Math.round(g(a).width) < aWas,
    `2 and it was a, on the other side, that paid: ${show()}`);
  arm();
}

// Unlike the MIN_PANE floor above, this floor is the client's own, learned and reserved by clampSizes.
{
  const [, b] = reset(2);
  focus(b);
  const c = open('c');
  focus(c);
  const d = open('d');
  const a = wins[0];

  d.floor.width = 600;
  d._g = { ...g(d), width: 600 };     // and it has already taken that width rather than its slot
  settle();                           // which is where the adapter learns the figure
  advance(5000);
  focus(c);
  assert.ok(Math.round(g(d).width) >= 600, `2b d holds its floor: ${show()}`);
  arm();
  const aWas = Math.round(g(a).width), cWas = Math.round(g(c).width);
  for (let i = 0; i < 5; i++) arrow('right');
  assert.ok(Math.round(g(d).width) >= 600, `2b d never gave up its minimum: ${show()}`);
  assert.ok(Math.round(g(c).width) > cWas, `2b but c still grew: ${show()}`);
  assert.ok(Math.round(g(a).width) < aWas, `2b by taking from a: ${show()}`);
  arm();
}

// A learned floor goes stale when the client starts accepting less (smaller font, zoom); narrowing the
// window is the cue to offer it less again.
{
  const [a, b] = reset(2);
  a.floor.width = 1000;
  a._g = { ...g(a), width: 1000 };
  settle(4);
  assert.ok(Math.round(g(a).width) >= 1000, `2c a holds the floor it was learned from: ${show()}`);
  assert.deepEqual(W.count(() => settle(4)), [], '2c and that settles');
  a.floor.width = 0;
  advance(5000);
  focus(a);
  arm();
  for (let i = 0; i < 3; i++) arrow('left');
  arm();
  settle(4);
  assert.ok(Math.round(g(a).width) < 1000, `2c Left narrows it below the floor it no longer has: ${show()}`);
  assert.deepEqual(W.count(() => settle(4)), [], '2c and it settles there');

  // A client that still enforces it is offered less once per press, refuses, and is learned again.
  a.floor.width = 1000;
  a._g = { ...g(a), width: 1000 };
  settle(4);
  advance(5000);
  focus(a);
  arm();
  for (let i = 0; i < 3; i++) arrow('left');
  arm();
  settle(4);
  assert.ok(Math.round(g(b).x) >= Math.round(g(a).x + g(a).width), `2c the neighbour gave the floor back: ${show()}`);
  assert.deepEqual(W.count(() => settle(4)), [], '2c and nothing keeps bouncing');
}

// The column is made by splitting, so the pair starts even and only the arrow moves the seam.
{
  const [a, b] = reset(2);
  focus(b);
  const c = open('c');                // a | (b over c)
  assert.ok(Math.abs(g(b).x - g(c).x) < 2 && g(a).x < g(b).x, `3 start is a | column: ${show()}`);
  const top = g(b).y < g(c).y ? b : c;
  const bottom = top === b ? c : b;
  focus(top);
  arm();
  const start = g(top).height;
  arrow('down');
  const tall = g(top).height;
  assert.ok(tall > start, `3 Down heightens: ${show()}`);
  arrow('up');
  assert.ok(g(top).height < tall, `3 and Up shortens, on the same chord: ${show()}`);
  assert.ok(g(bottom).height > 0, `3 the other half is still there: ${show()}`);
  assert.ok(Math.abs(g(a).height - (968 - 16)) < 2, `3 the neighbour column is whole: ${show()}`);
  arm();
}

// runAction is reached from a shortcut and a throw there kills the script, so unknown handlers are inert.
{
  reset(2);
  advance(5000);
  P.action('resize-in');
  assert.equal(ui.activeMode, '', '4 an unknown action arms nothing');
  arm();
  P.action('resize-in');
  assert.equal(ui.activeMode, 'resize', '4 and leaves an armed mode armed');
  arm();
}

// Mirrors Shell::resize :4814: the step starts at 10, adds 2 per repeat and caps at 20, so a tap is 12.
{
  const [p] = reset(2);
  focus(p);
  advance(5000);
  arm();
  const deltas = [];
  let last = g(p).width;
  for (let i = 0; i < 6; i++) {
    arrow('right');
    deltas.push(g(p).width - last);
    last = g(p).width;
  }
  assert.deepEqual(deltas, [12, 14, 16, 18, 20, 20], '11 the step accelerates from 12 and stops at 20: ' + deltas.join(' '));

  // A held arrow at keyboard rate would re-animate on every step and flicker.
  const steady = g(p).width;
  for (let i = 0; i < 5; i++) { advance(20); P.action('focus-right'); }
  assert.equal(g(p).width, steady, '11 repeats inside 200ms are dropped: ' + show());

  // Down moves nothing here; the key pressed, not its effect, is what resets the acceleration.
  arrow('down');
  const w1 = g(p).width;
  arrow('right');
  assert.equal(g(p).width - w1, 12, '11 changing direction starts the acceleration again');

  arm();
  arm();
  const w0 = g(p).width;
  arrow('right');
  assert.equal(g(p).width - w0, 12, '11 arming the mode again starts over');
  arm();
  const was = ws.activeWindow;
  P.action('focus-right');
  assert.notEqual(ws.activeWindow, was, '11 with the mode off the arrows go back to moving focus');
}

// A toggled resize mode outlives its use, so the next Meta+R disarms it. chordhold/ sees releases and drives
// resize-arm/resize-release, which are untimed and idempotent because the plugin blocks key repeat.
{
  const [p] = reset(2);
  focus(p);
  advance(5000);

  P.action('resize-release');
  assert.equal(ui.activeMode, '', '5 releasing what was never armed does nothing');

  P.action('resize-arm');
  assert.equal(ui.activeMode, 'resize', '5 the chord closing arms the mode');
  P.action('resize-arm');
  P.action('resize-arm');
  assert.equal(ui.activeMode, 'resize', '5 and holding it does not toggle back off');
  advance(1000);
  P.action('resize-arm');
  assert.equal(ui.activeMode, 'resize', '5 nor does a begin past the repeat window');

  const before = Math.round(g(p).width);
  arrow('right');
  assert.ok(Math.round(g(p).width) > before, `5 the arrows resize while it is held: ${show()}`);

  P.action('resize-release');
  assert.equal(ui.activeMode, '', '5 the chord opening ends the mode');
  P.action('resize-release');
  assert.equal(ui.activeMode, '', '5 twice is still ended');

  const was = ws.activeWindow;
  P.action('focus-right');
  assert.notEqual(ws.activeWindow, was, '5 the arrows went back to moving focus');
}

