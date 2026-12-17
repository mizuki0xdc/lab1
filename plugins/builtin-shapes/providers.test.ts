import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { PluginContext, ShapeProvider } from '../../src/public.js';
import plugin from './index.js';

function registered() {
  const providers = new Map<string, ShapeProvider>();
  plugin.activate({
    registerShape(name, provider) {
      assert.equal(providers.has(name), false);
      assert.equal(name, provider.type);
      providers.set(name, provider);
    },
  } as PluginContext);
  return providers;
}

test('six providers create and read back the same geometry, paint, text and order', () => {
  const providers = registered();
  const cases = [
    ['rect', ['1', '2', '3', '4', 'red']],
    ['circle', ['1', '2', '3']],
    ['ellipse', ['1', '2', '3', '4']],
    ['line', ['1', '2', '3', '4', 'blue']],
    ['text', ['1', '2', '空 格 & < >']],
  ] as const;
  assert.deepEqual([...providers.keys()], [...cases.map(([type]) => type), 'g']);
  const groups = providers.get('g')!;
  const group = groups.create('a', []);
  const children = cases.map(([tag, args]) => {
    const provider = providers.get(tag)!;
    const node = provider.create(tag + '-1', args);
    group.append(node);
    const record = { tag, id: node.id, attributes: node.getAttributes(), text: node.textContent };
    const loaded = provider.read(record, []);
    assert.equal(loaded.type, tag);
    assert.equal(loaded.describe(), node.describe());
    return loaded;
  });
  const loaded = groups.read({ id: 'a', tag: 'g', attributes: { 'data-kind': 'unknown' } }, children);
  assert.equal(loaded.kind, 'g');
  assert.deepEqual(loaded.getSerializationAttributes(), {});
  assert.deepEqual(loaded.children.map(c => c.describe()), group.children.map(c => c.describe()));
  assert.ok(loaded.children.every(c => c.parent === loaded));
});

test('providers reject invalid geometry and nested leaf elements', () => {
  const providers = registered();
  const rect = providers.get('rect')!;
  assert.throws(() => rect.create('r', ['1', '2', '-1', '2']), /width/);
  const child = providers.get('g')!.create('g1', []);
  for (const tag of ['rect', 'text']) {
    assert.throws(() => providers.get(tag)!.read({ tag, id: 'leaf', attributes: {} }, [child]), /unexpected children|nested text/);
  }
});

test('ordinary groups and downgraded groups reject raw text before attaching children', () => {
  const group = registered().get('g')!;
  const child = group.create('child', []);
  const record = { tag: 'g', id: 'parent', attributes: { 'data-kind': 'absent' } };
  assert.throws(() => group.read({ ...record, text: 'lost' }, [child]), /unexpected text outside text element/);
  assert.equal(child.parent, null);
  assert.equal(group.read({ ...record, text: ' \n ' }, [child]).children[0], child);
});
