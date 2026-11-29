// Geometry is written once per action, a window already in place is not rewritten (not even at
// fractional scale), and a client that will not take its slot is not asked again.
import assert from 'node:assert';
import { createWorld, show } from './harness/fake-kwin.mjs';

// Every extra write restarts KWin's geometry animation, which shows as flicker.
{
  const w = await createWorld(process.argv);
  const a = w.open('a'), b = w.open('b'), c = w.open('c');
  w.open('d');
  for (const [x, dir] of [[c, 'window-up'], [a, 'window-right'], [b, 'window-left'], [a, 'window-down']]) {
    w.focus(x);
    const per = w.tally(() => w.P.action(dir));
    const worst = Math.max(0, ...Object.values(per));
    console.log(`${dir}: ${JSON.stringify(per)}`);
    assert.ok(worst <= 1, `${dir} wrote a window's geometry ${worst} times: ${JSON.stringify(per)}`);
  }
}

{
  const w = await createWorld(process.argv);
  const capped = w.open({ cls: 'capped', max: { w: 600 } });
  w.open('b');
  const c = w.open('c');
  w.open('d');
  w.settle({ n: 3, step: 1600 });
  assert.ok(capped._g.width === 600, 'capped stays short of its slot: ' + show(capped));
  assert.deepEqual(w.count(() => w.settle({ n: 5, step: 1600 })), [], 'an idle workspace moves no window');
  w.focus(c);
  const per = w.tally(() => w.P.action('window-up'));
  assert.ok(per.b && per.c, 'the move relaid b and c: ' + JSON.stringify(per));
  assert.equal(per.capped, undefined, 'a relayout does not ask capped again for the slot it refused: ' + JSON.stringify(per));
}

// At scale 1.6 a 788px slot lands as 788.125, so an exact comparison would rewrite every window.
{
  const w = await createWorld(process.argv);
  const open = (cls) => w.open({ cls, scale: 1.6 });
  const a = open('a'), b = open('b'), c = open('c');
  w.settle();
  console.log('fractional:', show([a, b, c]));
  assert.ok([a, b, c].some((x) => x._g.width % 1 !== 0 || x._g.height % 1 !== 0), 'geometry is fractional');
  assert.deepEqual(w.count(() => w.settle({ n: 8 })), [], 'an idle fractional layout is not rewritten');
  const before = { ...a._g };
  w.focus(c);
  const per = w.tally(() => w.P.action('window-up'));
  console.log('fractional window-up:', JSON.stringify(per), show([a, b, c]));
  assert.ok(c._g.y < b._g.y, 'c moved above b: ' + show([b, c]));
  assert.deepEqual(a._g, before, 'a stays in place');
  assert.equal(per.a, undefined, 'a, already in place, is not rewritten: ' + JSON.stringify(per));
}

console.log('OK sim7');
