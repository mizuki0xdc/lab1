import { EditorError } from '../EditorError.js';

/** Composite component. State is exposed through copies, never mutable bags. */
export abstract class Shape {
  protected readonly attributes = new Map<string, string>();
  private owner: Shape | null = null;

  constructor(readonly id: string) {
    if (!id || /\s/.test(id)) throw new EditorError('id must be nonempty and contain no whitespace');
  }

  /** Physical SVG element name. The provider and CLI identify this shape by kind. */
  abstract readonly type: string;
  abstract initialize(args: readonly string[]): void;
  abstract move(dx: number, dy: number): void;
  abstract scale(factor: number): void;
  abstract clone(): Shape;
  get kind(): string { return this.type; }
  getSerializationAttributes(): Readonly<Record<string,string>> { return this.getAttributes(); }
  validate(): void { this.children.forEach(child => child.validate()); }
  assertChildRemoval(_child: Shape): void {}
  assertUngroup(): void {}

  get parent(): Shape | null { return this.owner; }
  get children(): readonly Shape[] { return []; }
  get isContainer(): boolean { return false; }
  get textContent(): string | undefined { return undefined; }

  /** Container implementations update membership and the back-reference together. */
  protected static setParent(child: Shape, parent: Shape | null): void { child.owner = parent; }
  getAttributes(): Readonly<Record<string, string>> { return Object.fromEntries(this.attributes); }

  set(name: string, value: string): void {
    if (!['fill', 'stroke', 'stroke-width'].includes(name)) {
      throw new EditorError(`unknown attribute: ${name}`);
    }
    if (name === 'stroke-width' && EditorError.number(value, name) < 0) {
      throw new EditorError('stroke-width must not be negative');
    }
    this.attributes.set(name, value);
  }

  append(_shape: Shape): void { throw new EditorError(`not a container: ${this.id}`); }
  insert(_index: number, _shape: Shape): void { throw new EditorError(`not a container: ${this.id}`); }
  remove(_shape: Shape): void { throw new EditorError(`not a container: ${this.id}`); }

  describe(): string {
    const attrs = [this.geometrySummary(true), this.styleSummary()].filter(Boolean).join(' ');
    const content = this.textContent === undefined ? '' : ` ${JSON.stringify(this.textContent)}`;
    return `${this.type}#${this.id}${attrs ? `  ${attrs}` : ''}${content}`;
  }

  geometrySummary(_compact = false): string { return ''; }
  styleSummary(): string {
    return ['fill', 'stroke', 'stroke-width'].filter(key => this.attributes.has(key))
      .map(key => `${key}=${this.attributes.get(key)}`).join(' ');
  }
  creationSummary(parentId?: string): string {
    return `${this.kind}#${this.id} created${parentId ? ` in g#${parentId}` : ''}`;
  }
  attributeSummary(attribute: string, value: string | undefined, _restoring: boolean): string {
    const displayed = value === undefined ? '(unset)' : JSON.stringify(value);
    return `${this.kind}#${this.id} updated: ${attribute}=${displayed}`;
  }
  movementSummary(dx: number, dy: number, backward = false): string {
    return `${this.kind}#${this.id} moved ${backward ? 'back ' : ''}by (${dx},${dy})`;
  }

  protected copyTo(target: Shape): void {
    for (const [key, value] of this.attributes) target.attributes.set(key, value);
  }
}
