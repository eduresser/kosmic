// Swap mode mirrors SwapWindowGrab (grabs/swap.rs) and keyboard_swap (input/mod.rs :2420): arrows navigate
// and the trade happens on the way out, with whatever is focused then.
import assert from 'node:assert';
import { createWorld, advance, assertNoHole, show } from './harness/fake-kwin.mjs';

const near = (a, b) => Math.abs(a.x - b.x) <= 1 && Math.abs(a.y - b.y) <= 1 &&
                       Math.abs(a.width - b.width) <= 1 && Math.abs(a.height - b.height) <= 1;

async function world(n) {
  const w = await createWorld(process.argv, { selection: true });
  const made = [];
  for (let i = 0; i < n; i++) made.push(w.open('r' + i));
  w.settle({ n: 2 });
  w.focus(made[0]);
  const home = new Map(made.map((x) => [x, { ...x._g }]));
  const settle = w.settle;
  return Object.assign(w, { made, home, settle: () => settle({ n: 2 }), list: () => show(w.onDesk()) });
}

{
  const w = await world(4);
  const [p] = w.made;
  w.P.action('swap-window');
  assert.ok(w.mark.shown, 'the marked window is pointed at');

  // settle() between keys: a swap spans seconds, and the correction loop must not cancel the mode.
  for (const a of ['focus-right', 'focus-down', 'focus-right']) { w.P.action(a); w.settle(); }
  assert.ok(w.mark.shown, 'the mode survived the correction loop');
  const landed = w.ws.activeWindow;
  assert.notEqual(landed, p, 'the focus went somewhere: ' + w.list());

  w.P.action('swap-window');
  w.settle();
  assert.ok(near(p._g, w.home.get(landed)), 'the marked window took the slot the focus ended on: ' + w.list());
  assert.ok(near(landed._g, w.home.get(p)), 'and the window there took its place: ' + w.list());
  assert.equal(w.ws.activeWindow, p, 'the keyboard stays on the window that was marked');
  assertNoHole(w.onDesk(), w.area, 8);
}

// cosmic-comp matches Focus bindings without modifiers (grabs/swap.rs :59), but a KWin script only gets
// keys through registerShortcut chords, so the arrows keep their Meta and the mode has to announce it.
{
  const w = await world(2);
  advance(5000);
  w.P.action('swap-window');
  assert.deepEqual(w.modes, ['swap'], 'arming the swap says so');

  // Spaced so the second press is not swallowed as a keyboard repeat.
  advance(1000);
  w.P.action('swap-window');
  assert.equal(w.ui.activeMode, '', 'the second press did leave the mode');
  assert.deepEqual(w.modes, ['swap'], 'leaving it says nothing');

  advance(1000);
  w.P.action('resize');
  assert.deepEqual(w.modes, ['swap', 'resize'], 'and so does the resize');
  advance(1000);
  w.P.action('resize');
  assert.equal(w.ui.activeMode, '', 'and the resize left too');
}

// KWin delivers auto-repeat to global shortcuts (input.cpp :1099), so a held arming chord toggled the mode
// and swapped on every other repeat; repeats are recognised by KWin's default timing (600ms, then 25/s).
{
  const w = await world(2);
  const [p, q] = w.made;
  advance(5000);
  w.P.action('swap-window');
  assert.deepEqual(w.modes, ['swap'], 'the press arms the mode');

  advance(600);
  w.P.action('swap-window');
  for (let i = 0; i < 40; i++) { advance(40); w.P.action('swap-window'); }
  assert.deepEqual(w.modes, ['swap'], 'a held chord arms once and stays armed: ' + JSON.stringify(w.modes));
  assert.ok(near(p._g, w.home.get(p)) && near(q._g, w.home.get(q)),
    'and nothing was swapped while it was held: ' + w.list());

  // After a swallowed repeat the guard shrinks to one repeat gap, so a deliberate re-press is not delayed.
  advance(300);
  w.P.action('focus-right');
  const landed = w.ws.activeWindow;
  assert.notEqual(landed, p, 'the arrows still work while the mode is held');
  advance(300);
  w.P.action('swap-window');
  w.settle();
  assert.ok(near(p._g, w.home.get(landed)), 'and a deliberate second press trades: ' + w.list());
  assert.equal(w.ui.activeMode, '', 'leaving the mode leaves it off');

  // A different chord is a different gesture, even back to back: only one key can be held.
  advance(50);
  w.modes.length = 0;
  w.P.action('resize');
  assert.deepEqual(w.modes, ['resize'], 'another chord straight after is not read as a repeat');
}

// The kosmic-chordhold plugin sees key releases and drives swap-arm/swap-commit like COSMIC's hold
// (input/mod.rs:2407-2426); both are untimed and idempotent because begin and end may not pair up.
{
  const w = await world(2);
  const [p, q] = w.made;
  advance(5000);

  w.P.action('swap-commit');
  assert.equal(w.ui.activeMode, '', 'committing with nothing armed arms nothing');
  assert.ok(near(p._g, w.home.get(p)) && near(q._g, w.home.get(q)), 'and trades nothing: ' + w.list());

  w.P.action('swap-arm');
  w.P.action('swap-arm');
  assert.equal(w.ui.activeMode, 'swap', 'the chord going down arms the mode');
  assert.deepEqual(w.modes, ['swap'], 'and says so once, though the plugin may begin twice');
  // Past the repeat window, so only arm's idempotence keeps it armed.
  advance(1000);
  w.P.action('swap-arm');
  assert.equal(w.ui.activeMode, 'swap', 'a late second begin leaves it armed');
  assert.deepEqual(w.modes, ['swap'], 'and does not arm it again');

  w.P.action('focus-right');
  const landed = w.ws.activeWindow;
  assert.notEqual(landed, p, 'the arrows still choose while the chord is held');

  // No gap: the plugin blocks the key, so there is no repeat to tell a press apart from.
  w.P.action('swap-commit');
  w.settle();
  assert.equal(w.ui.activeMode, '', 'the chord coming up leaves the mode');
  assert.ok(near(p._g, w.home.get(landed)), 'and trades on the way out: ' + w.list());
  assert.equal(w.ws.activeWindow, p, 'the keyboard stays on the window that was marked');

  const after = new Map(w.made.map((x) => [x, { ...x._g }]));
  w.P.action('swap-commit');
  w.settle();
  assert.ok(near(p._g, after.get(p)) && near(q._g, after.get(q)), 'a second end trades nothing: ' + w.list());
}

