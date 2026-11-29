// The Selection marker, which focusdim and the outline plugin read: flush with the focused slot, covering
// a window that spilled out of it, and left alone by a panel popup taking focus.
import assert from 'node:assert';
import { createWorld } from './harness/fake-kwin.mjs';

const world = () => createWorld(process.argv, { settings: {}, selection: true, bars: true });
const rectOf = (g) => ({ x: g.x, y: g.y, w: g.width, h: g.height });
const js = JSON.stringify;

// Regression: activating a panel popup (specialWindow) moved `cur` and hid the active hint. Both halves are
// needed: the activation handler ignores chrome, and updateSelection falls back to the last real window.
{
  const w = await world();
  const { P, ui, mark, focus } = w;
  const key = () => (mark.shown && mark.rect ? js(mark.rect) : 'hidden');

  const left = w.open('app-a');
  const right = w.open('app-b');
  assert.ok(mark.shown, 'the focused window should be marked');
  const onRight = key();

  // Flags transcribed from a live windowActivated log of a plasmashell applet popup.
  const popup = w.open({
    cls: 'panel-popup', normalWindow: false, specialWindow: true, onAllDesktops: true, desktops: [],
    moveable: false, resizeable: false,
  });
  assert.ok(mark.shown, 'opening a panel popup must not hide the active hint');
  assert.strictEqual(key(), onRight, 'and must not move it');

  // arrange() runs updateSelection on every timer pass, which used to hide the hint while the popup held focus.
  P.reconcile();
  assert.ok(mark.shown, 'a layout pass while the popup holds focus must not hide it either');
  assert.strictEqual(key(), onRight, 'nor move it');

  // Swap is a toggle here (KWin gives no key release), so it can be on while the user reaches for the panel.
  // Armed via swap-arm because the toggle reads two presses at a frozen clock as one key repeat.
  focus(right);
  P.action('swap-arm');
  assert.strictEqual(ui.activeMode, 'swap', 'swap mode should be on');
  focus(popup);
  assert.strictEqual(ui.activeMode, 'swap', 'a panel popup must not cancel the mode');
  P.action('swap-commit');
  assert.strictEqual(ui.activeMode, '', 'and it still ends when asked');

  focus(right);
  assert.strictEqual(key(), onRight, 'the hint is back on the same window when focus returns');
  focus(left);
  assert.ok(mark.shown, 'focusing another window keeps the hint up');
  assert.notStrictEqual(key(), onRight, 'and moves it to that window');

  // KWin's specialWindow excludes dialogs on purpose; widening the guard to `!normalWindow` would fail here.
  w.open({ cls: 'app-a', normalWindow: false, dialog: true });
  assert.ok(!mark.shown, 'a dialog is focus, and it has no slot, so the hint goes out');
}

// The marker rect is what focusdim measures every window against, so it decides what stays lit.
{
  const w = await world();
  const { P, area, mark, focus } = w;
  const p = w.open('p'), q = w.open('q');
  w.settle({ n: 2 });
  focus(p);
  assert.ok(mark.shown, 'the focused window is pointed at');
  // Not grown: a marker reaching half a gap into the neighbour keeps that neighbour undimmed.
  assert.deepEqual(mark.rect, rectOf(p._g), 'flush with the window');

  const first = { ...mark.rect };
  focus(q);
  const second = { ...mark.rect };
  assert.ok(second.x > first.x + first.w, 'two markers do not touch: ' + js(first) + ' then ' + js(second));

  P.action('focus-out');
  assert.ok(mark.shown, 'the selection is still pointed at');
  assert.deepEqual(mark.rect, { x: first.x, y: first.y, w: second.x + second.w - first.x, h: first.h },
    'the group marker spans both windows exactly');
  assert.ok(mark.rect.x >= area.x && mark.rect.y >= area.y &&
            mark.rect.x + mark.rect.w <= area.x + area.width && mark.rect.y + mark.rect.h <= area.y + area.height,
            'and stayed on the screen: ' + js(mark.rect));

  P.action('focus-in');
  assert.deepEqual(mark.rect, second, 'back to the window it came from');

  const other = { id: 'elsewhere' };
  w.desks.push(other);
  q.desktops = [other]; q.desktopsChanged.emit();
  focus(q);
  assert.ok(!mark.shown, 'nothing is pointed at on a desktop that is not showing');
}

// A client may refuse a size and spill over its neighbour; upstream (tiling/mod.rs :5481) cannot hit this,
// so the marker has to cover where the window went, not only its slot.
{
  const w = await world();
  const { mark, focus } = w;
  const p = w.open('p'), q = w.open('q');
  w.settle({ n: 2 });
  focus(p);
  const slot = { ...p._g };
  const overflow = { ...slot, width: slot.width + 220 };
  p.floor.width = overflow.width;
  p._g = { ...overflow };
  w.settle({ n: 2 });

  assert.ok(mark.shown, 'the window is still pointed at');
  assert.ok(mark.rect.x + mark.rect.w >= overflow.x + overflow.width,
    'the marker reaches the far edge of where the window actually went: ' + js(mark.rect) + ' for ' + js(overflow));
  assert.ok(mark.rect.x <= slot.x && mark.rect.y <= slot.y,
    'and still covers the slot it was given: ' + js(mark.rect) + ' for ' + js(slot));

  focus(q);
  assert.deepEqual(mark.rect, rectOf(q._g), 'a window that complied is hugged by its slot alone');
}

console.log('sim32 ok');
