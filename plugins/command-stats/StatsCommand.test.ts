import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Group, Shape, SvgDocument } from '../../src/public.js';
import type { ExecutionContext } from '../../src/public.js';
import { StatsCommand } from './StatsCommand.js';

class Leaf extends Shape {
  constructor(id: string, readonly type: string) { super(id); }
  override initialize(): void {}
  override move(): void {}
  override scale(): void {}
  override clone(): Shape { return new Leaf(this.id, this.type); }
}
class BoxFixture extends Group {
  override get kind(): string { return 'box'; }
}
function context(document: SvgDocument): ExecutionContext {
  const forbidden = (): never => { throw new Error('stats must only read the document'); };
  return {
    document: () => document, edit: forbidden, init: forbidden, read: forbidden,
    save: forbidden, canvas: forbidden, tree: forbidden, show: forbidden,
    help: forbidden, undo: forbidden, redo: forbidden,
  };
}
test('stats preserves first-seen DFS order and counts nested containers separately', () => {
  const document = new SvgDocument();
  document.add(new Leaf('t', 'text'));
  const g = new Group('g1');
  const box = new BoxFixture('b');
  box.append(new Leaf('b-rect', 'rect'));
  box.append(new Leaf('b-label', 'text'));
  g.append(new Leaf('r', 'rect'));
  g.append(box);
  document.add(g);
  document.add(new Leaf('c', 'circle'));
  const before = document.all().map(shape => shape.id);
  assert.equal(new StatsCommand().execute([], context(document)), 'text: 2  rect: 2  circle: 1  (total 5, containers 2)');
  assert.deepEqual(document.all().map(shape => shape.id), before);
});
test('stats handles empty documents and rejects extra arguments', () => {
  const command = new StatsCommand();
  const ctx = context(new SvgDocument());
  assert.equal(command.execute([], ctx), '(total 0, containers 0)');
  assert.throws(() => command.execute(['extra'], ctx), /stats does not accept arguments/);
});
