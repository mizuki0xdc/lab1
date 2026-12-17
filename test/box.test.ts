import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRequire } from 'node:module';
import { mkdtemp, writeFile, readFile, unlink, rmdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHost } from '../src/host/bootstrap.js';
import { Tokenizer } from '../src/cli/Tokenizer.js';
import { SvgCodec } from '../src/infrastructure/SvgCodec.js';
import boxPlugin from '../plugins/shape-box/index.js';
import stats from '../plugins/command-stats/activate.js';

const require = createRequire(import.meta.url);
async function fixture() {
  const host = await createHost();
  const run = (line: string) => host.editor.execute(new Tokenizer().parse(line));
  assert.ok(await host.registry.activate(boxPlugin, require('../plugins/shape-box/package.json')));
  assert.match(await run('help'), /^create box /m);
  await run('init');
  await run('create g scene');
  return { host, run };
}

const create = 'create box n 120 100 160 60 "开始" in scene';
test('edit and undo messages use the semantic type while tree keeps the SVG type', async () => {
  const { run } = await fixture();
  await run(create);
  await run('create box peer 10 10 50 30 "peer"');
  assert.equal(await run('addto n peer'), 'box#peer moved into box#n');
  assert.equal(await run('delete peer'), 'box#peer deleted');
  assert.equal(await run('undo'), 'box#peer restored into box#n');
  assert.match(await run('undo'), /^box#peer restored into svg /);
  for (const command of ['scale n 2', 'front n', 'set n stroke red']) {
    assert.match(await run(command), /^box#n /);
    assert.match(await run('undo'), /^box#n /);
  }
  assert.match(await run('tree n'), /^g#n \(box\)$/m);
});

test('nested boxes move and scale as a unit and stats counts their leaves in DFS order', async () => {
  const { host, run } = await fixture();
  assert.ok(await host.registry.activate(stats, require('../plugins/command-stats/package.json')));
  await run(create);
  await run('create box inner 0 0 40 20 "nested" in n');
  await run('create line l 0 0 1 2 in n');
  assert.equal(await run('stats'), 'rect: 2  text: 2  line: 1  (total 5, containers 3)');
  const before = await run('tree');
  assert.equal((before.match(/\(box\)/g) ?? []).length, 2);
  assert.match(await run('tree n'), /^g#n \(box\)$/m);
  await run('move n 10 20');
  await run('scale n 2');
  assert.match(await run('show n-rect'), /x=260 y=240 width=320 height=120/);
  assert.match(await run('show inner-label'), /x=60 y=70/);
  await run('undo');
  await run('undo');
  assert.equal(await run('tree'), before);
  await run('redo');
  assert.equal(host.editor.document().find('inner').kind, 'box');
  await run('delete inner');
  await run('undo');
  assert.match(await run('tree inner'), /\(box\)/);
});

test('all derived IDs are reserved atomically and every detachment route keeps the box valid', async () => {
  const { run } = await fixture();
  for (const id of ['n', 'n-label', 'n-rect']) {
    await run('create g ' + id);
    const previous = await run('tree');
    await assert.rejects(run(create), new RegExp('id already exists: ' + id + '$'));
    assert.equal(await run('tree'), previous);
    await run('undo');
  }
  await run(create);
  await run('create g other');
  await run('move n 1 1');
  await run('undo');
  const previous = await run('tree');
  for (const command of ['ungroup n', 'delete n-rect', 'delete n-label', 'addto other n-rect',
    'group bad other n-label', 'group bad n-rect n-label', 'front n-rect', 'back n-label']) {
    await assert.rejects(run(command), /cannot ungroup composite shape: n|required child/);
    assert.equal(await run('tree'), previous);
  }
  await run('redo');
  assert.match(await run('show n-rect'), /x=121 y=101/);
});

test('box attributes each occupy one history slot, default attributes still work', async () => {
  const { run } = await fixture();
  await run(create);
  const initial = await run('tree');
  await run('set n fill #f5a623');
  const painted = await run('tree');
  assert.match(painted, /rect#n-rect .*fill=#f5a623/);
  assert.equal(await run('undo'), 'box#n fill restored: "#4a90d9"');
  assert.equal(await run('tree'), initial);
  await run('redo');
  assert.equal(await run('tree'), painted);
  await run('set n label "处理数据 v2"');
  const changed = await run('tree');
  assert.match(changed, /text#n-label .*"处理数据 v2"/);
  assert.equal(await run('undo'), 'box#n label restored: "开始"');
  assert.equal(await run('tree'), painted);
  await run('redo');
  assert.equal(await run('tree'), changed);
  await run('set n-rect fill red');
  assert.match(await run('show n-rect'), /fill=red/);
  await assert.rejects(run('set n-rect label bad'), /unknown attribute: label/);
  await run('set n stroke black');
  assert.match(await run('show n'), /stroke=black/);
});

test('ambiguous and partially failing handlers cannot change a box or either history stack', async () => {
  const { host, run } = await fixture();
  await run(create);
  await run('set n label next');
  await run('undo');
  const before = await run('tree');
  let calls = 0;
  assert.ok(await host.registry.activate({
    activate(c) {
      c.registerAttribute('fault', {
        handles: (s, a) => s.kind === 'box' && (a === 'label' || a === 'stroke'),
        apply: draft => {
          calls++;
          draft.find('n-rect').set('fill', 'bad');
          draft.find('n-label').set('text', 'bad');
          throw new Error('partial failure');
        },
      });
    },
  }, { name: 'fault', contributes: { attributes: ['fault'] } }));
  await assert.rejects(run('set n label later'), /conflicting attribute handlers: n\/label/);
  assert.equal(calls, 0);
  await assert.rejects(run('set n stroke green'), /partial failure/);
  assert.equal(calls, 1);
  assert.equal(await run('tree'), before);
  await run('redo');
  assert.match(await run('tree'), /"next"/);
  await run('undo');
  await run('undo');
  assert.doesNotMatch(await run('tree'), /g#n/);
});

test('SVG round trip, optional downgrade and invalid reads preserve the live session', async t => {
  const { host, run } = await fixture();
  const folder = await mkdtemp(join(tmpdir(), 'svg-box-'));
  const path = join(folder, 'box.svg');
  t.after(async () => { await unlink(path).catch(() => undefined); await rmdir(folder); });
  await run(create);
  await run('set n label "开始 & <test>"');
  await run('set n fill red');
  const original = await run('tree');
  await run(`save "${path}"`);
  const xml = await readFile(path, 'utf8');
  assert.match(xml, /<g id="n" data-kind="box">/);
  assert.doesNotMatch(xml, / label="/);
  await run(`read "${path}"`);
  assert.equal(await run('tree'), original);
  const bare = await createHost();
  const fallback = new SvgCodec(bare.factory).decode(xml).document;
  assert.equal(fallback.find('n').kind, 'g');
  assert.equal(fallback.find('n-label').textContent, '开始 & <test>');
  assert.equal(fallback.find('n-rect').getAttributes().fill, 'red');
  await assert.rejects(bare.editor.execute(['create','box','n']), /no document/);
  await bare.editor.execute(['init']);
  await assert.rejects(bare.editor.execute(['create','box','n']), /unknown shape type: box/);
  await run('set n label after');
  await run('undo');
  for (const [children, message] of [
    ['<rect id="n-rect"/>', /n-label/],
    ['<line id="n-rect"/><text id="n-label"/>', /n-rect/],
    ['<rect id="n-rect"/><g id="sub"><text id="n-label"/></g>', /n-label/],
    ['<rect id="n-rect"/><rect id="n-rect"/>', /id already exists/],
  ] as const) {
    await writeFile(path, `<svg><g id="n" data-kind="box">${children}</g></svg>`);
    await assert.rejects(run(`read "${path}"`), message);
    assert.equal(await run('tree'), original);
  }
  await run('redo');
  assert.equal(host.editor.document().find('n-label').textContent, 'after');
});
