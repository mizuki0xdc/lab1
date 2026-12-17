import { EditorError } from './EditorError.js';
import { Group } from './shapes/Group.js';
import type { Shape } from './shapes/Shape.js';

export class SvgDocument {
  private root = new Group('__document_root__');
  private canvasWidth: number;
  private canvasHeight: number;

  constructor(width = 800, height = 600) {
    this.canvasWidth = width;
    this.canvasHeight = height;
    this.resize(width, height);
  }
  get width(): number { return this.canvasWidth; }
  get height(): number { return this.canvasHeight; }
  get children(): readonly Shape[] { return this.root.children; }

  resize(width: number, height: number): void {
    if (![width, height].every(n => Number.isFinite(n) && n > 0)) throw new EditorError('canvas dimensions must be positive');
    this.canvasWidth = width;
    this.canvasHeight = height;
  }
  all(): Shape[] {
    const result: Shape[] = [];
    const visit = (shape: Shape): void => {
      result.push(shape);
      shape.children.forEach(visit);
    };
    this.children.forEach(visit);
    return result;
  }
  find(id: string): Shape {
    const shape = this.all().find(item => item.id === id);
    if (!shape) throw new EditorError(`no such shape: ${id}`);
    return shape;
  }
  container(id?: string): Shape {
    if (id === undefined) return this.root;
    const shape = this.all().find(item => item.id === id);
    if (!shape) throw new EditorError(`no such container: ${id}`);
    if (!shape.isContainer) throw new EditorError(`not a container: ${id}`);
    return shape;
  }
  assertAvailable(id: string): void {
    if (id === this.root.id || this.all().some(shape => shape.id === id)) throw new EditorError(`id already exists: ${id}`);
  }
  add(shape: Shape, parentId?: string): void {
    const pending: Shape[] = [shape];
    const ids = new Set<string>();
    while (pending.length) {
      const item = pending.pop()!;
      this.assertAvailable(item.id);
      if (ids.has(item.id)) throw new EditorError(`id already exists: ${item.id}`);
      ids.add(item.id);
      pending.push(...item.children);
    }
    shape.validate();
    this.container(parentId).append(shape);
  }
  delete(id: string): void { const shape = this.find(id); shape.parent!.remove(shape); }
  group(id: string, ids: readonly string[], group:Shape = new Group(id)): void {
    this.assertAvailable(id);
    if (!ids.length || new Set(ids).size !== ids.length) throw new EditorError('group requires distinct shape ids');
    const selected = ids.map(item => this.find(item));
    for (const shape of selected) {
      for (let parent = shape.parent; parent && parent !== this.root; parent = parent.parent) {
        if (selected.includes(parent)) throw new EditorError(`cannot group a container into its own descendant: ${parent.id}`);
      }
    }
    // Stable document traversal order, irrespective of argument order or old parents.
    const ordered = this.all().filter(shape => selected.includes(shape));
    const parent = ordered[0]!.parent!;
    const index = parent.children.indexOf(ordered[0]!);
    ordered.forEach(shape => group.append(shape));
    parent.insert(index, group);
  }
  ungroup(id: string): void {
    const group = this.container(id);
    group.assertUngroup();
    const parent = group.parent!;
    if (parent === this.root) throw new EditorError(`cannot ungroup top-level container: ${id}`);
    const index = parent.children.indexOf(group);
    const children = [...group.children];
    parent.remove(group);
    children.forEach((shape, offset) => parent.insert(index + offset, shape));
  }
  addTo(containerId: string, id: string): void { this.container(containerId).append(this.find(id)); }
  reorder(id: string, front: boolean): void {
    const shape = this.find(id);
    const parent = shape.parent!;
    parent.remove(shape);
    parent.insert(front ? parent.children.length : 0, shape);
  }
  clone(): SvgDocument {
    const copy = new SvgDocument(this.width, this.height);
    copy.root = this.root.clone();
    return copy;
  }
  validate(): void {
    const ids = new Set<string>();
    const visit = (shape: Shape, parent: Shape | null): void => {
      if (shape.parent !== parent) throw new EditorError(`inconsistent parent: ${shape.id}`);
      if (ids.has(shape.id)) throw new EditorError(`id already exists: ${shape.id}`);
      ids.add(shape.id);
      for (const child of shape.children) visit(child, shape);
      // A third-party container may not delegate its validate() to its children.
      if (parent) shape.validate();
    };
    visit(this.root, null);
  }
  contentKey(): string {
    return JSON.stringify([this.width, this.height, this.all().map(shape => [
      shape.id, shape.kind, shape.getSerializationAttributes(), shape.textContent, shape.parent?.id,
    ])]);
  }
}
