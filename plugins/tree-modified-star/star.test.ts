import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Group, SvgDocument } from '../../src/public.js';
import type { EditorEvent, PluginContext, TreeDecorator } from '../../src/public.js';
import plugin from './index.js';

function setup() {
  let decorator!: TreeDecorator;
  plugin.activate({
    registerDecorator(name, item) { assert.equal(name, 'modified-star'); decorator = item; },
  } as PluginContext);
  const notify = (kind: EditorEvent['kind'], document: SvgDocument, savedDocument?: SvgDocument) =>
    decorator.onEvent!({ kind, document: document.clone(), savedDocument: savedDocument?.clone() });
  const marked = (document: SvgDocument) => [undefined, ...document.all()]
    .filter(node => decorator.decorate(node, { document }) === '*')
    .map(node => node?.id ?? 'svg');
  return { notify, marked };
}

test('new, save, deep edit, undo, redo and reverting by value mark exactly one path', () => {
  const a = setup(), b = setup();
  const doc = new SvgDocument();
  a.notify('init', doc);
  assert.deepEqual(a.marked(doc), []);
  doc.add(new Group('outer'));
  doc.add(new Group('inner'), 'outer');
  doc.add(new Group('leaf'), 'inner');
  doc.add(new Group('sibling'), 'outer');
  a.notify('edit', doc);
  assert.deepEqual(a.marked(doc), ['svg', 'outer', 'inner', 'leaf', 'sibling']);
  doc.find('leaf').set('fill', 'blue');
  const saved = doc.clone();
  a.notify('save', doc, saved);
  assert.deepEqual(a.marked(doc), []);
  b.notify('read', saved, saved);
  doc.find('leaf').set('fill', 'red');
  a.notify('edit', doc, saved);
  const path = ['svg', 'outer', 'inner', 'leaf'];
  assert.deepEqual(a.marked(doc), path);
  assert.deepEqual(b.marked(saved), []);
  a.notify('undo', saved, saved);
  assert.deepEqual(a.marked(saved), []);
  a.notify('redo', doc, saved);
  assert.deepEqual(a.marked(doc), path);
  doc.find('leaf').set('fill', 'blue');
  a.notify('edit', doc, saved);
  assert.deepEqual(a.marked(doc), []);
});

test('removals, order, reparenting, canvas size and new document reset are content changes', () => {
  const { notify, marked } = setup();
  const doc = new SvgDocument();
  doc.add(new Group('one'));
  doc.add(new Group('two'));
  doc.add(new Group('a'), 'one');
  doc.add(new Group('b'), 'one');
  const saved = doc.clone();
  notify('read', doc, saved);
  doc.reorder('a', true);
  notify('edit', doc, saved);
  assert.deepEqual(marked(doc), ['svg', 'one']);
  doc.addTo('two', 'a');
  notify('edit', doc, saved);
  assert.deepEqual(marked(doc), ['svg', 'one', 'two', 'a']);
  doc.delete('a');
  notify('edit', doc, saved);
  assert.deepEqual(marked(doc), ['svg', 'one']);
  const resized = saved.clone();
  resized.resize(900, 600);
  notify('canvas', resized, saved);
  assert.deepEqual(marked(resized), ['svg']);
  const empty = new SvgDocument(900, 600);
  notify('init', empty);
  empty.add(new Group('a'));
  notify('edit', empty);
  assert.deepEqual(marked(empty), ['svg', 'a']);
  empty.delete('a');
  notify('undo', empty);
  assert.deepEqual(marked(empty), []);
});

test('attribute insertion order does not turn identical content into a modification', () => {
  const { notify, marked } = setup();
  const a = new SvgDocument(), b = new SvgDocument();
  a.add(new Group('g')); b.add(new Group('g'));
  a.find('g').set('fill', 'white'); a.find('g').set('stroke', 'red');
  b.find('g').set('stroke', 'red'); b.find('g').set('fill', 'white');
  notify('read', a, a);
  notify('edit', b, a);
  assert.deepEqual(marked(b), []);
});
