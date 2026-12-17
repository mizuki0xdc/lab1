import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRequire } from 'node:module';
import { mkdtemp, writeFile, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHost } from '../src/host/bootstrap.js';
import star from '../plugins/tree-modified-star/index.js';

test('failed SVG imports keep the save point, path, document, decorator and both history stacks', async t => {
  const { editor, registry } = await createHost();
  const manifest = createRequire(import.meta.url)('../plugins/tree-modified-star/package.json');
  assert.ok(await registry.activate(star, manifest));
  const dir = await mkdtemp(join(tmpdir(), 'svg-readback-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const output = join(dir, 'original.svg'), input = join(dir, 'invalid.svg');
  const run = (...args: string[]) => editor.execute(args);
  await run('init');
  await run('create', 'text', 'old', '1', '2', 'saved');
  await run('save', output);
  const clean = await run('tree');
  await run('set', 'old', 'text', 'first');
  await run('set', 'old', 'text', 'second');
  await run('undo');
  const before = await run('tree');
  for (const [body, error] of [
    ['<g>bad</g>', /unexpected text outside text element/],
    ['<g><g><![CDATA[bad]]></g></g>', /unexpected text outside text element/],
    ['<g data-kind="box">bad<rect id="r"/></g>', /unexpected text outside text element/],
    ['<text><tspan>bad</tspan></text>', /nested text markup is not supported/],
    ['<g data-kind="rect"/>', /unknown attribute: data-kind/],
    ['<circle data-kind="text"/>', /unknown attribute: data-kind/],
    ['<rect data-kind="absent"/>', /unknown attribute: data-kind/],
    ['<rect data-kind="g"><text>hello</text></rect>', /unknown attribute: data-kind/],
    ['<g data-kind=""/>', /unknown attribute: data-kind/],
  ] as const) {
    await writeFile(input, '<svg>' + body + '</svg>');
    await assert.rejects(run('read', input), error);
    assert.equal(await run('tree'), before);
  }
  await run('redo');
  assert.match(await run('tree'), /"second" \*/);
  await run('undo');
  await run('undo');
  assert.equal(await run('tree'), clean);
  await run('redo');
  await run('save');
  assert.match(await readFile(output, 'utf8'), />first<\/text>/);
  assert.equal(await readFile(input, 'utf8'), '<svg><g data-kind=""/></svg>');
});
