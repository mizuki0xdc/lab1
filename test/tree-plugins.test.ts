import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRequire } from 'node:module';
import { createHost } from '../src/host/bootstrap.js';
import { Tokenizer } from '../src/cli/Tokenizer.js';
import star from '../plugins/tree-modified-star/index.js';
import box from '../plugins/shape-box/index.js';

const require = createRequire(import.meta.url);
const plugins = {
  box: [box, require('../plugins/shape-box/package.json')],
  star: [star, require('../plugins/tree-modified-star/package.json')],
} as const;

async function setup(order: ('star' | 'box')[]) {
  const { editor, registry } = await createHost({
    store: {
      async read() { throw new Error('failed read'); },
      async write(path) { if (path === 'bad.svg') throw new Error('failed save'); },
    },
  });
  for (const key of order) {
    const [plugin, manifest] = plugins[key];
    assert.ok(await registry.activate(plugin, manifest));
  }
  const run = (line: string) => editor.execute(new Tokenizer().parse(line));
  await run('init');
  await run('create g flowchart');
  return run;
}

test('one modified label marks only its ancestors, including the canvas, until saved or undone', async () => {
  const run = await setup(['box', 'star']);
  await run('create box n1 120 100 160 60 "开始" in flowchart');
  await run('create g untouched in flowchart');
  assert.match(await run('tree'), /g#n1 \(box\) \*$/m);
  await run('save good.svg');
  const saved = await run('tree');
  assert.doesNotMatch(saved, /\*/);
  await run('set n1 label "处理数据"');
  const changed = await run('tree');
  assert.equal(changed, [
    'svg (800x600) *',
    '└── g#flowchart *',
    '    ├── g#n1 (box) *',
    '    │   ├── rect#n1-rect  x=120 y=100 w=160 h=60 fill=#4a90d9',
    '    │   └── text#n1-label  (140,135) "处理数据" *',
    '    └── g#untouched',
  ].join('\n'));
  await assert.rejects(run('save bad.svg'), /failed save/);
  await assert.rejects(run('read bad.svg'), /failed read/);
  assert.equal(await run('tree'), changed);
  await run('undo');
  assert.equal(await run('tree'), saved);
  await assert.rejects(run('delete n1-label'), /required child/);
  assert.equal(await run('tree'), saved);
  await run('redo');
  assert.equal(await run('tree'), changed);
  await run('save good.svg');
  assert.doesNotMatch(await run('tree'), /\*/);
  await run('set n1 label "开始"');
  assert.match(await run('tree'), /"开始" \*$/m);
});

test('decorators work independently and compose strictly in registration order', async () => {
  const onlyStar = await setup(['star']);
  assert.equal(await onlyStar('tree'), 'svg (800x600) *\n└── g#flowchart *');
  const onlyBox = await setup(['box']);
  const reversed = await setup(['star', 'box']);
  const command = 'create box a 10 10 100 30 "a"';
  await onlyBox(command);
  await reversed(command);
  assert.match(await reversed('tree a'), /^g#a \* \(box\)$/m);
  assert.match(await onlyBox('tree a'), /^g#a \(box\)$/m);
  assert.doesNotMatch(await onlyBox('tree'), /\*/);
  assert.equal(await onlyStar('tree'), 'svg (800x600) *\n└── g#flowchart *');
});
