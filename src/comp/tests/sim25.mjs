// Mirrors cosmic-comp is_dialog :20 and has_floating_exception :93 (data/tiling-exceptions.ron).
// appid and title must match in the same rule; matching them across rules would float every window of a listed app.
import assert from 'node:assert';
import { loadCore } from './harness/core-tree.mjs';

const { isDialog, compileExceptions, hasFloatingException, DEFAULT_EXCEPTIONS } = await loadCore(process.argv);

assert.strictEqual(isDialog(null), false);
assert.strictEqual(isDialog({}), false, 'a plain window is not a dialog');
assert.strictEqual(isDialog({ transient: true }), true, 'having a parent makes it one');
assert.strictEqual(isDialog({ modal: true }), true);
assert.strictEqual(isDialog({ dialog: true }), true);
assert.strictEqual(isDialog({ override: true }), true, 'override-redirect counts');

assert.strictEqual(
    isDialog({ minSize: { w: 400, h: 300 }, maxSize: { w: 400, h: 300 } }), true,
    'min == max is a fixed-size window');
assert.strictEqual(
    isDialog({ minSize: { w: 400, h: 300 }, maxSize: { w: 800, h: 600 } }), false,
    'a window that can grow is not');
assert.strictEqual(
    isDialog({ minSize: { w: 0, h: 0 }, maxSize: { w: 0, h: 0 } }), false,
    'both unset is not a fixed size, it is no constraint at all');
assert.strictEqual(isDialog({ minSize: { w: 400, h: 300 } }), false, 'a minimum alone says nothing');
assert.strictEqual(isDialog({ maxSize: { w: 400, h: 300 } }), false);

{
    const ex = compileExceptions([
        { appid: 'app-a', title: '^.*?(Guard|Login).*' },
        { appid: 'app-b', title: 'app-b Assistant' },
    ]);

    assert.ok(hasFloatingException(ex, 'app-a', 'app-a Guard'), 'both halves of one rule match');
    assert.ok(!hasFloatingException(ex, 'app-a', 'Library'),
        'the right app with the wrong title does not float');
    assert.ok(!hasFloatingException(ex, 'app-b', 'app-a Guard'),
        'the appid of one rule and the title of another is not a match');
    assert.ok(hasFloatingException(ex, 'app-b', 'app-b Assistant'));
    assert.ok(!hasFloatingException(ex, 'app-c', 'Anything'));
}

{
    const ex = compileExceptions([{ appid: 'app-a', title: '.*' }]);
    assert.ok(hasFloatingException(ex, 'app-a', 'whatever'));
    assert.ok(hasFloatingException(ex, 'app-a', ''));
}
{
    const ex = compileExceptions([{ appid: '', titles: ['Popup'] }]);
    assert.ok(hasFloatingException(ex, 'anything-at-all', 'Popup'));
    assert.ok(!hasFloatingException(ex, 'anything-at-all', 'Other'));
}

{
    const ex = compileExceptions([{ appid: 'app-a', titles: ['Setup', 'License Activation'] }]);
    assert.strictEqual(ex.length, 2, 'two titles, two rules');
    assert.ok(hasFloatingException(ex, 'app-a', 'Setup'));
    assert.ok(hasFloatingException(ex, 'app-a', 'License Activation'));
    assert.ok(!hasFloatingException(ex, 'app-a', 'Project'));
}

{
    const bad = [];
    const ex = compileExceptions([
        { appid: '[unclosed', title: '.*' },
        { appid: 'app-b', title: '.*' },
    ], (rule, err) => bad.push({ rule, err }));

    assert.strictEqual(ex.length, 1, 'only the sound rule survives');
    assert.strictEqual(bad.length, 1, 'and the broken one is reported');
    assert.strictEqual(bad[0].rule.appid, '[unclosed');
    assert.ok(bad[0].err.length > 0, 'with the reason, so it can be logged');
    assert.ok(hasFloatingException(ex, 'app-b', 'x'));
}

{
    const bad = [];
    const ex = compileExceptions([{ appid: 'app-a', title: '(' }], (r, e) => bad.push(e));
    assert.strictEqual(ex.length, 0, 'a broken title drops the rule too');
    assert.strictEqual(bad.length, 1);
}

{
    const ex = compileExceptions([{ appid: 'app-a', title: 'Login' }]);
    assert.ok(!hasFloatingException(ex, null, null));
    assert.ok(!hasFloatingException(null, 'app-a', 'Login'), 'no rules, no exceptions');
}

// One case per shape of rule in the default list.
{
    const ex = compileExceptions(DEFAULT_EXCEPTIONS);

    assert.ok(hasFloatingException(ex, 'ibus-ui-gtk3', 'anything'), 'ibus-.* is a prefix rule');
    assert.ok(hasFloatingException(ex, 'anything', 'Discord Updater'), 'the .* appid rule is title-only');
    // COSMIC's empty-appid rule floats any window titled Steam, library included; kept as upstream.
    assert.ok(hasFloatingException(ex, 'something-else', 'Steam'));
    assert.ok(!hasFloatingException(ex, 'Steam', 'Half-Life'), 'but a window with another title tiles');
    assert.ok(hasFloatingException(ex, 'TelegramDesktop', 'Media viewer'));
    assert.ok(!hasFloatingException(ex, 'TelegramDesktop', 'Telegram'), 'a title rule leaves the main window tiled');

    assert.ok(hasFloatingException(ex, 'org.kde.plasmashell', 'any title'), 'Plasma surfaces stay out of the tree');
    assert.ok(!hasFloatingException(ex, 'my-plasmashell-helper', 'x'), 'an anchored rule does not swallow a neighbour');

    // Its capture window is never drawn, so a tile reserved for it would stay empty.
    assert.ok(hasFloatingException(ex, 'spectacle', 'any title'));
    assert.ok(hasFloatingException(ex, 'org.kde.spectacle', 'any title'));
    assert.ok(!hasFloatingException(ex, 'spectacle-viewer', 'x'));
}

// A silently dropped default rule would look like the exception list doing nothing.
{
    const bad = [];
    const ex = compileExceptions(DEFAULT_EXCEPTIONS, (r, e) => bad.push({ r, e }));
    assert.deepStrictEqual(bad, [], 'no default rule has a broken pattern');
    const expanded = DEFAULT_EXCEPTIONS.reduce((n, r) => n + r.titles.length, 0);
    assert.strictEqual(ex.length, expanded, 'and every title became a rule');
}

console.log('sim25 ok');
