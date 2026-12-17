import { EditorError, Group } from '../../src/public.js';
import type { Shape } from '../../src/public.js';

/** A group in SVG, with two mandatory children and any number of nested shapes. */
export class Box extends Group {
  override get kind(): string { return 'box'; }

  static from(shape: Shape): Box {
    if (!(shape instanceof Box)) throw new EditorError(`expected box: ${shape.id}`);
    return shape;
  }

  private part(role: 'rect' | 'label'): Shape {
    const id = this.id + '-' + role;
    const type = role === 'rect' ? 'rect' : 'text';
    const parts = this.children.filter(child => child.id === id);
    const part = parts[0];
    if (!part || parts.length !== 1 || part.type !== type || part.isContainer) {
      throw new EditorError(`invalid box ${this.id}: expected one direct <${type}> child ${id}`);
    }
    return part;
  }

  readPart(key: 'fill' | 'label'): string | undefined {
    return key === 'fill' ? this.part('rect').getAttributes().fill : this.part('label').textContent;
  }

  setPart(key: 'fill' | 'label', value: string): void {
    if (key === 'fill') this.part('rect').set('fill', value);
    else this.part('label').set('text', value);
  }

  override getSerializationAttributes() {
    return { ...this.getAttributes(), 'data-kind': this.kind };
  }

  override clone(): Box {
    const copy = new Box(this.id);
    this.copyTo(copy);
    for (const child of this.children) copy.append(child.clone());
    return copy;
  }

  override validate(): void {
    this.part('rect');
    this.part('label');
    super.validate();
  }

  override assertChildRemoval(child: Shape): void {
    if (child.id === this.id + '-rect' || child.id === this.id + '-label') {
      throw new EditorError(`cannot remove required child ${child.id} of box ${this.id}`);
    }
  }

  override assertUngroup(): never {
    throw new EditorError(`cannot ungroup composite shape: ${this.id}`);
  }

  override creationSummary(parentId?: string): string {
    const parts = `g#${this.id} + rect#${this.id}-rect + text#${this.id}-label`;
    return `box#${this.id} created (${parts})${parentId ? ' in g#' + parentId : ''}`;
  }

  override movementSummary(dx: number, dy: number, backward = false): string {
    return `box#${this.id} moved ${backward ? 'back ' : ''}by (${dx},${dy})`;
  }

  override attributeSummary(attribute: string, value: string | undefined, restoring: boolean): string {
    if (attribute === 'fill' && !restoring) return `box#${this.id} fill propagated to ${this.id}-rect`;
    if (attribute === 'fill' || attribute === 'label') {
      const displayed = value === undefined ? '(unset)' : JSON.stringify(value);
      return `box#${this.id} ${attribute} ${restoring ? 'restored' : 'updated'}: ${displayed}`;
    }
    return super.attributeSummary(attribute, value, restoring);
  }
}
