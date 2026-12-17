import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Group, Shape, SvgDocument } from '../../src/public.js';
import type { AttributeHandler, ShapeProvider, TreeDecorator } from '../../src/public.js';
import plugin from './index.js';

// No built-in provider, command, loader or other plugin is used here.
class Part extends Shape {
  constructor(id: string, readonly type: string, readonly args: readonly string[] = []) {
    super(id);
    if (type === 'text') this.attributes.set('text', args[2] ?? '');
    if (type === 'rect' && args[4]) this.set('fill', args[4]);
  }
  override get textContent() { return this.attributes.get('text'); }
  override set(name: string, value: string) {
    if (name === 'text' && this.type === 'text') this.attributes.set(name, value);
    else super.set(name, value);
  }
  override initialize() {}
  override move() {}
  override scale() {}
  override clone() { const copy = new Part(this.id, this.type, this.args); this.copyTo(copy); return copy; }
}

function setup() {
  let provider!: ShapeProvider;
  let label!: TreeDecorator;
  const handlers = new Map<string, AttributeHandler>();
  plugin.activate({
    get directory(): never { throw new Error('box cannot depend on directory services'); },
    registerCommand() { assert.fail('box must not add commands'); },
    registerShape(name, item) { assert.equal(name, 'box'); provider = item; },
    registerDecorator(name, item) { assert.equal(name, 'box-type-label'); label = item; },
    registerAttribute(name, item) { handlers.set(name, item); },
    createShape(type, id, args) { return new Part(id, type, args); },
  });
  assert.deepEqual([...handlers.keys()], ['box-fill', 'box-label']);
  return { provider, label, handlers };
}
const args = ['120', '100', '160', '60', '开始'];
test('create/clone preserve the two required children, identity, style and guards', () => {
  const { provider, label } = setup();
  assert.throws(() => provider.create('b', args.slice(1)), /invalid parameters/);
  assert.throws(() => provider.create('b', ['NaN', ...args.slice(1)]), /invalid number/);
  const box = provider.create('b', args);
  box.set('stroke', 'blue');
  const nested = provider.create('nested', args);
  box.append(nested);
  const copy = box.clone();
  copy.validate();
  assert.equal(copy.type, 'g');
  assert.equal(copy.kind, 'box');
  assert.equal(copy.getSerializationAttributes()['data-kind'], 'box');
  assert.equal(copy.getAttributes().stroke, 'blue');
  assert.deepEqual(copy.children.map(c => c.id), ['b-rect', 'b-label', 'nested']);
  assert.deepEqual((copy.children[1] as Part).args, ['140', '135', '开始']);
  assert.notEqual(copy.children[0], box.children[0]);
  assert.equal(copy.children[2]!.kind, 'box');
  assert.throws(() => copy.assertUngroup(), /cannot ungroup/);
  assert.throws(() => copy.remove(copy.children[0]!), /required child/);
  assert.throws(() => new Group('other').append(copy.children[1]!), /required child/);
  copy.remove(copy.children[2]!);
  const context = { document: new SvgDocument() };
  assert.equal(label.decorate(copy, context), '(box)');
  assert.equal(label.decorate(new Group('x'), context), '');
  assert.equal(label.decorate(undefined, context), '');
});
test('each handler selects one box attribute and writes only to the supplied draft', () => {
  const { provider, handlers } = setup();
  const original = new SvgDocument();
  original.add(provider.create('n', args));
  const draft = original.clone();
  const before = original.contentKey();
  for (const [key, value] of [['fill', 'red'], ['label', 'new title']] as const) {
    const handler = handlers.get('box-' + key)!;
    assert.ok(handler.handles(draft.find('n'), key));
    assert.ok(!handler.handles(draft.find('n-rect'), key));
    assert.ok(!handler.handles(new Group('g'), key));
    assert.ok(!handler.handles(draft.find('n'), 'stroke'));
    handler.apply(draft, 'n', key, value);
    assert.equal(handler.read!(draft.find('n'), key), value);
  }
  assert.equal(draft.find('n-rect').getAttributes().fill, 'red');
  assert.equal(draft.find('n-label').textContent, 'new title');
  assert.deepEqual(draft.find('n').getAttributes(), {});
  assert.equal(original.contentKey(), before);
});
test('read resolves parts by direct ID and type, including when order differs', () => {
  const { provider } = setup();
  const record = { id: 'n', tag: 'g', attributes: { id: 'n', 'data-kind': 'box', stroke: 'blue' } };
  const box = provider.read(record, [new Part('n-label', 'text'), new Part('n-rect', 'rect')]);
  assert.equal(box.kind, 'box');
  assert.equal(box.getAttributes().stroke, 'blue');
  assert.equal(box.children[0]!.id, 'n-label');
  assert.throws(() => provider.read(record, [new Part('n-rect', 'rect')]), /n-label/);
  assert.throws(() => provider.read(record, [new Part('n-rect', 'line'), new Part('n-label', 'text')]), /n-rect/);
  assert.throws(() => provider.read({ ...record, tag: 'rect' }, []), /invalid box/);
});
