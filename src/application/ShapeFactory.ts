import { EditorError } from '../domain/EditorError.js';
import type { Shape } from '../domain/shapes/Shape.js';
import type { ShapeRecord } from '../extensions/ShapeProvider.js';
import { ExtensionRegistry } from '../extensions/ExtensionRegistry.js';
export class ShapeFactory {
  constructor(readonly registry: ExtensionRegistry) {}
  create(type: string, id: string, args: readonly string[]): Shape {
    return this.registry.createShape(type,id,args);
  }
  read(record: ShapeRecord, children: readonly Shape[] | (() => readonly Shape[])): Shape {
    const kind = record.attributes['data-kind'];
    const provider = (kind && this.registry.getShape(kind)) || this.registry.getShape(record.tag);
    if (!provider) throw new EditorError(`unknown shape type: ${record.tag} (is the plugin loaded?)`);
    provider.validateContent?.(record, typeof children === 'function' || children.length > 0);
    const shape = provider.read(record, typeof children === 'function' ? children() : children);
    if (shape.id !== record.id) throw new EditorError('shape provider changed the requested id');
    if (shape.type !== record.tag) {
      throw new EditorError(`incompatible SVG tag for ${provider.type}: expected <${record.tag}>, got <${shape.type}>`);
    }
    if (shape.kind !== provider.type) {
      throw new EditorError(`incompatible shape kind: expected ${provider.type}, got ${shape.kind}`);
    }
    shape.validate();
    return shape;
  }
}
