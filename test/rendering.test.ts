import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Group, SvgDocument } from '../src/public.js';
import { TreeFormatter } from '../src/application/TreeFormatter.js';
import { ExtensionRegistry } from '../src/extensions/ExtensionRegistry.js';
import { ModifiedStar } from '../plugins/tree-modified-star/ModifiedStar.js';

class CountedDocument extends SvgDocument {
  clones = 0;
  override clone(): SvgDocument { this.clones++; return super.clone(); }
}

test('each decorator gets one private document pair per rendering, independent of row count', async () => {
  const registry = new ExtensionRegistry();
  const formatter = new TreeFormatter(registry);
  const current = new CountedDocument(), saved = new CountedDocument();
  for (let i = 0; i < 100; i++) {
    current.add(new Group('g' + i));
    saved.add(new Group('g' + i));
  }
  formatter.tree(current, undefined, saved);
  assert.equal(current.clones, 0);
  assert.ok(await registry.activate({ activate(c) {
    c.registerDecorator('mutator', { decorate(shape, context) {
      if (!shape) {
        assert.equal(context.document.width, 800);
        context.document.resize(10, 10);
        context.savedDocument!.resize(10, 10);
        context.document.find('g0').set('fill', 'red');
      } else {
        // This deliberately nonconforming decorator sees its own changes on later rows.
        assert.equal(context.document.width, 10);
        assert.equal(context.savedDocument!.width, 10);
        if (shape.id === 'g0') assert.equal(shape.getAttributes().fill, 'red');
      }
      return '';
    } });
    c.registerDecorator('observer', { decorate(shape, context) {
      assert.equal(context.document.width, 800);
      assert.equal(context.savedDocument!.width, 800);
      assert.equal(shape?.getAttributes().fill, undefined);
      return shape ? shape.id : 'root';
    } });
  } }, { name: 'render', contributes: { decorators: ['mutator', 'observer'] } }));
  for (let render = 1; render <= 2; render++) {
    const output = formatter.tree(current, undefined, saved);
    assert.match(output, /^svg \(800x600\) root/);
    assert.match(output, /g#g99 g99$/);
    assert.equal(current.clones, render * 2);
    assert.equal(saved.clones, render * 2);
    assert.equal(current.find('g0').getAttributes().fill, undefined);
  }
});

test('a decorator activated after the last event compares once per render and observes later changes', () => {
  const star = new ModifiedStar();
  const saved = new SvgDocument();
  saved.add(new Group('g'));
  const document = saved.clone();
  let passes = 0;
  const all = document.all.bind(document);
  document.all = () => { passes++; return all(); };
  const context = { document, savedDocument: saved };
  const node = all()[0]!;
  assert.equal(star.decorate(undefined, context), '');
  assert.equal(star.decorate(node, context), '');
  assert.equal(passes, 1);
  node.set('fill', 'red');
  assert.equal(star.decorate(node, { ...context }), '*');
  assert.equal(passes, 2);
});
