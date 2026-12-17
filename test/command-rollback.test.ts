import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, relative, sep } from 'node:path';
import { createHost } from '../src/host/bootstrap.js';
import { SvgDocument } from '../src/public.js';
import type { EditorEvent, ExecutionContext } from '../src/public.js';

async function fixture() {
  const written: string[] = [];
  const events: EditorEvent[] = [];
  const host = await createHost({ store: {
    async read() { return { document: new SvgDocument(11, 12), warnings: [] }; },
    async write(path) {
      if (path === 'unwritable') throw new Error('disk error');
      written.push(path);
    },
  } });
  const actions: Record<string, (c: ExecutionContext) => unknown> = {
    'bad-init': c => c.init(['123', '456']),
    'bad-size': c => c.canvas(['22', '33']),
    'bad-read': c => c.read(['other.svg']),
    'bad-save': c => c.save(['other.svg']),
    'bad-undo': c => c.undo(),
    'bad-redo': c => c.redo(),
  };
  assert.ok(await host.registry.activate({
    activate(context) {
      context.registerDecorator('events', { decorate: () => '', onEvent: event => events.push(event) });
      for (const [name, action] of Object.entries(actions)) context.registerCommand(name, {
        name, syntax: name, requiresDocument: false, mode: ['bad-undo', 'bad-redo'].includes(name) ? 'history' : 'document',
        async execute(_, ctx) { await action(ctx); throw new Error('after ' + name); },
      });
    },
  }, { name: 'faults', contributes: { commands: Object.keys(actions), decorators: ['events'] } }));
  return { run: (...tokens: string[]) => host.editor.execute(tokens), written, events };
}

test('a failed document command restores even an empty session and an unset save path', async () => {
  const { run, written, events } = await fixture();
  await assert.rejects(run('bad-init'), /after bad-init/);
  await assert.rejects(run('canvas'), /no document/);
  assert.equal(events.length, 0);
  await run('init');
  await assert.rejects(run('bad-save'), /after bad-save/);
  await assert.rejects(run('save'), /no file path/);
  await assert.rejects(run('undo'), /undo not allowed/);
  assert.deepEqual(written, []);
  assert.equal(events.length, 1);
});

test('a staged save leaves real files untouched on failure and commits the selected version on success', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'staged-svg-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const file = join(dir, 'target.svg'), second = join(dir, 'second.svg');
  await writeFile(file, 'existing');
  const { registry, editor } = await createHost();
  assert.ok(await registry.activate({
    activate(context) {
      context.registerCommand('stage', {
        name: 'stage', syntax: 'stage', mode: 'document', requiresDocument: true,
        async execute([action], ctx) {
          await ctx.save([file]);
          if (action === 'throw') throw new Error('late failure');
          if (action === 'two') return ctx.save([second]);
          ctx.canvas(['23', '45']);
          await ctx.read([file]);
          return ctx.canvas([]);
        },
      });
    },
  }, { name: 'staging', contributes: { commands: ['stage'] } }));
  await editor.execute(['init', '100', '200']);
  await assert.rejects(editor.execute(['stage', 'throw']), /late failure/);
  await assert.rejects(editor.execute(['stage', 'two']), /one destination/);
  assert.equal(await readFile(file, 'utf8'), 'existing');
  await assert.rejects(readFile(second, 'utf8'), { code: 'ENOENT' });
  assert.equal(await editor.execute(['stage', 'commit']), 'canvas 100x200');
  assert.match(await readFile(file, 'utf8'), /width="100" height="200"/);
});

async function aliasHost() {
  const { registry, editor } = await createHost();
  assert.ok(await registry.activate({ activate(c) {
    c.registerCommand('alias', {
      name: 'alias', syntax: 'alias', mode: 'document', requiresDocument: true,
      async execute(args, ctx) {
        await ctx.save([args[1]!]);
        ctx.canvas(['30', '40']);
        if (args[0] === 'save') return ctx.save([args[2]!]);
        return ctx.read([args[2]!]);
      },
    });
  } }, { name: 'alias-test', contributes: { commands: ['alias'] } }));
  await editor.execute(['init', '10', '20']);
  return (...args: string[]) => editor.execute(args);
}

test('equivalent destinations can be saved twice, but another directory is a separate target', async t => {
  const root = await mkdtemp(join(process.cwd(), '.verify-paths-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(join(root, 'sub'));
  const file = join(root, 'file.svg');
  const alias = [relative(process.cwd(), root), 'sub', '..', 'file.svg'].join(sep);
  const run = await aliasHost();
  await assert.rejects(run('alias', 'save', file, join(root, 'sub', 'file.svg')), /one destination/);
  assert.equal(await run('canvas'), 'canvas 10x20');
  await assert.rejects(readFile(file), { code: 'ENOENT' });
  assert.equal(await run('alias', 'save', file, alias), 'saved to ' + alias + ' (0 elements)');
  assert.match(await readFile(file, 'utf8'), /width="30" height="40"/);
  assert.equal(await run('save'), 'saved to ' + file + ' (0 elements)');
});

test('an alias can read the staged snapshot before publication, even over stale disk contents', async t => {
  const root = await mkdtemp(join(tmpdir(), 'svg alias-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(join(root, 'sub'));
  const file = join(root, 'file.svg');
  const alias = [root, 'sub', '..', 'file.svg'].join(sep);
  const run = await aliasHost();
  for (const stale of [false, true]) {
    if (stale) await writeFile(file, '<svg width="99" height="88"/>');
    assert.equal(await run('alias', 'read', file, alias), 'read ' + alias + ' (0 elements)');
    assert.equal(await run('canvas'), 'canvas 10x20');
    assert.match(await readFile(file, 'utf8'), /width="10" height="20"/);
    assert.equal(await run('save'), 'saved to ' + alias + ' (0 elements)');
  }
});

test('a directory link refers to the same save destination even for a new file', async t => {
  const root = await mkdtemp(join(tmpdir(), 'svg-linked-dir-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const dir = join(root, 'real'), link = join(root, 'alias');
  await mkdir(dir);
  await symlink(dir, link, process.platform === 'win32' ? 'junction' : 'dir');
  const file = join(dir, 'new.svg'), alias = join(link, 'new.svg');
  const run = await aliasHost();
  assert.equal(await run('alias', 'read', file, alias), 'read ' + alias + ' (0 elements)');
  assert.match(await readFile(file, 'utf8'), /width="10" height="20"/);
});

test('a late destination check cannot publish a save after its command failed', async () => {
  const writes: string[] = [];
  let resume!: (same: boolean) => void;
  let pending!: Promise<string>;
  const { registry, editor } = await createHost({ store: {
    sameDestination: () => new Promise<boolean>(resolve => { resume = resolve; }),
    async write(path) { writes.push(path); },
    async read() { throw new Error('unexpected read'); },
  } });
  assert.ok(await registry.activate({ activate(c) {
    c.registerCommand('late', {
      name: 'late', syntax: 'late', mode: 'document', requiresDocument: true,
      async execute(_, ctx) {
        await ctx.save(['first']);
        pending = ctx.save(['alias']);
        throw new Error('aborted');
      },
    });
  } }, { name: 'late', contributes: { commands: ['late'] } }));
  await editor.execute(['init']);
  await assert.rejects(editor.execute(['late']), /aborted/);
  resume(true);
  await assert.rejects(pending, /command ended/);
  await editor.execute(['tree']);
  await assert.rejects(editor.execute(['save']), /no file path/);
  assert.deepEqual(writes, []);
});

test('failed document and history commands preserve canvas, history, save point, path and events', async () => {
  const { run, written, events } = await fixture();
  await run('init');
  await run('create', 'text', 't', '1', '2', 'original');
  await run('save', 'original.svg');
  await run('set', 't', 'text', 'first');
  await run('set', 't', 'text', 'second');
  await run('undo');
  const tree = await run('tree'), count = events.length;
  for (const command of ['bad-size', 'bad-read', 'bad-init', 'bad-save', 'bad-undo', 'bad-redo']) {
    await assert.rejects(run(command), new RegExp('after ' + command));
    assert.equal(await run('tree'), tree);
    assert.equal(events.length, count);
  }
  await assert.rejects(run('save', 'unwritable'), /disk error/);
  assert.equal(events.length, count);
  assert.deepEqual(written, ['original.svg']);
  await run('redo');
  assert.match(await run('tree'), /second/);
  assert.equal(events.at(-1)?.savedDocument?.find('t').textContent, 'original');
  await run('undo');
  await run('undo');
  assert.match(await run('tree'), /original/);
  await run('save');
  assert.deepEqual(written, ['original.svg', 'original.svg']);
});
