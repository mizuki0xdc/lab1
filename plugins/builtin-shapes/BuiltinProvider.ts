import { EditorError } from '../../src/public.js';
import type { Shape, ShapeProvider, ShapeRecord } from '../../src/public.js';

/** Share Phase 1's parsing rules while keeping construction local to the plugin. */
export class BuiltinProvider implements ShapeProvider {
  constructor(readonly type: string, private readonly ShapeClass: new (id: string) => Shape,
    private readonly content: 'elements' | 'text' | 'empty' = 'empty') {}

  create(id: string, args: readonly string[]): Shape {
    const shape = new this.ShapeClass(id);
    shape.initialize(args);
    return shape;
  }

  validateContent(record: ShapeRecord, hasElements: boolean): void {
    // Only a group can stand in for an unavailable composite provider.
    const marker = record.attributes['data-kind'];
    if (record.tag !== this.type ||
        (marker !== undefined && (this.content !== 'elements' || !marker.trim() || marker === this.type))) {
      throw new EditorError('unknown attribute: data-kind');
    }
    if (this.content === 'elements') {
      if (record.text?.trim()) throw new EditorError('unexpected text outside text element');
    } else if (this.content === 'text') {
      if (hasElements) throw new EditorError('nested text markup is not supported');
    } else if (hasElements || record.text?.trim()) {
      throw new EditorError(`unexpected children in <${record.tag}>`);
    }
  }

  read(record: ShapeRecord, children: readonly Shape[]): Shape {
    this.validateContent(record, children.length > 0);
    const shape = new this.ShapeClass(record.id);
    for (const [key, value] of Object.entries(record.attributes)) {
      if (key !== 'id' && key !== 'data-kind') shape.set(key, value);
    }
    if (shape.isContainer) {
      children.forEach(child => shape.append(child));
    } else if (shape.textContent !== undefined) {
      shape.set('text', record.text ?? '');
    }
    return shape;
  }
}
