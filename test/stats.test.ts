import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRequire } from 'node:module';
import { createHost } from '../src/host/bootstrap.js';
import plugin from '../plugins/command-stats/activate.js';
import { Tokenizer } from '../src/cli/Tokenizer.js';
import { Shape } from '../src/public.js';
import { SvgCodec } from '../src/infrastructure/SvgCodec.js';

test('stats is optional, advertises its syntax, and preserves undo and redo', async () => {
  const host = await createHost();
  const run = (line: string) => host.editor.execute(new Tokenizer().parse(line));
  await assert.rejects(run('stats'), /unknown command: stats/);
  assert.doesNotMatch(await run('help'), /^stats$/m);
  const manifest = createRequire(import.meta.url)('../plugins/command-stats/package.json');
  assert.ok(await host.registry.activate(plugin, manifest));
  assert.match(await run('help'), /^stats$/m);
  await assert.rejects(run('dir'), /unknown command: dir/);
  await assert.rejects(run('stats'), /no document/);
  await run('init');
  assert.equal(await run('stats'), '(total 0, containers 0)');
  await run('create g outer');
  await run('create text t 1 2 "title" in outer');
  await run('create circle c 1 2 3');
  const before = await run('tree');
  assert.equal(await run('stats'), 'text: 1  circle: 1  (total 2, containers 1)');
  await run('undo');
  assert.equal(await run('stats'), 'text: 1  (total 1, containers 1)');
  await assert.rejects(run('stats extra'), /does not accept arguments/);
  await run('redo');
  assert.equal(await run('tree'), before);
});

test('leaf plugins using the same SVG element keep distinct kinds across read, clone and stats', async () => {
  class Polygon extends Shape {
    readonly type = 'polygon';
    constructor(id: string, private readonly name: string) { super(id); }
    override get kind(): string { return this.name; }
    override getSerializationAttributes() {
      return { 'data-kind': this.kind, points: this.kind === 'diamond' ? '1,0 2,1 1,2 0,1' : '0,0 1,1 0,1' };
    }
    override initialize() {}
    override move() {}
    override scale() {}
    override clone() { return new Polygon(this.id, this.name); }
  }
  const { registry, editor, factory } = await createHost();
  const shapes = ['diamond', 'triangle'];
  assert.ok(await registry.activate({ activate(context) {
    for (const type of shapes) context.registerShape(type, {
      type, create: id => new Polygon(id, type), read: record => new Polygon(record.id, type),
    });
  } }, { name: 'polygon-test', contributes: { shapes } }));
  assert.ok(await registry.activate(plugin, createRequire(import.meta.url)('../plugins/command-stats/package.json')));
  await editor.execute(['init']);
  for (const [i, type] of [...shapes, 'diamond'].entries()) await editor.execute(['create', type, 'p' + i]);
  assert.equal(await editor.execute(['stats']), 'diamond: 2  triangle: 1  (total 3, containers 0)');
  const codec = new SvgCodec(factory);
  const xml = codec.encode(editor.document());
  assert.match(xml, /<polygon id="p0" data-kind="diamond"/);
  const copy = codec.decode(xml).document.clone();
  assert.deepEqual(copy.all().map(s => s.kind), ['diamond', 'triangle', 'diamond']);
  assert.equal(codec.encode(copy), xml);
  assert.throws(() => codec.decode('<svg><circle data-kind="diamond"/></svg>'), /incompatible SVG tag/);
});
