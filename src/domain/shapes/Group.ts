import { EditorError } from '../EditorError.js';
import { Shape } from './Shape.js';

export class Group extends Shape {
  readonly type = 'g';
  private readonly items: Shape[] = [];
  override get children(): readonly Shape[] { return [...this.items]; }
  override get isContainer(): boolean { return true; }

  override initialize(args: readonly string[]): void {
    if (args.length) throw new EditorError('invalid parameters for g');
  }
  override move(dx: number, dy: number): void { this.items.forEach(shape => shape.move(dx, dy)); }
  override scale(factor: number): void {
    if (!Number.isFinite(factor) || factor <= 0) throw new EditorError('scale factor must be positive');
    this.items.forEach(shape => shape.scale(factor));
  }
  override append(shape: Shape): void { this.insert(this.items.length, shape); }
  override insert(index: number, shape: Shape): void {
    for (let ancestor: Shape | null = this; ancestor; ancestor = ancestor.parent) {
      if (ancestor === shape) throw new EditorError(`cannot group a container into its own descendant: ${shape.id}`);
    }
    shape.parent?.remove(shape);
    this.items.splice(index, 0, shape);
    Group.setParent(shape, this);
  }
  override remove(shape: Shape): void {
    this.assertChildRemoval(shape);
    const index = this.items.indexOf(shape);
    if (index < 0) throw new EditorError(`no such child: ${shape.id}`);
    this.items.splice(index, 1);
    Group.setParent(shape, null);
  }
  override clone(): Group {
    const copy = new Group(this.id);
    this.copyTo(copy);
    this.items.forEach(shape => copy.append(shape.clone()));
    return copy;
  }
}
