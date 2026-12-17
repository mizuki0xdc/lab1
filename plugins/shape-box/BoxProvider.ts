import { EditorError } from '../../src/public.js';
import type { PluginContext, Shape, ShapeProvider, ShapeRecord } from '../../src/public.js';
import { Box } from './Box.js';

export class BoxProvider implements ShapeProvider {
  readonly type = 'box';
  readonly syntax = 'create box <id> <x> <y> <w> <h> "label" [in <gid>]';

  constructor(private readonly shapes: Pick<PluginContext, 'createShape'>) {}

  create(id: string, args: readonly string[]): Box {
    if (args.length !== 5) throw new EditorError('invalid parameters for box');
    const x = EditorError.number(args[0], 'x');
    const y = EditorError.number(args[1], 'y');
    const height = EditorError.number(args[3], 'height');
    const box = new Box(id);
    // Delegate geometry validation and leaf construction to the registered providers.
    box.append(this.shapes.createShape('rect', id + '-rect', [...args.slice(0, 4), '#4a90d9']));
    box.append(this.shapes.createShape('text', id + '-label', [
      String(x + 20), String(y + height / 2 + 5), args[4]!,
    ]));
    box.validate();
    return box;
  }

  read(record: ShapeRecord, children: readonly Shape[]): Box {
    if (record.tag !== 'g' || record.text?.trim()) {
      throw new EditorError(`invalid box ${record.id}: expected a group with element children`);
    }
    const box = new Box(record.id);
    for (const [name, value] of Object.entries(record.attributes)) {
      if (name !== 'id' && name !== 'data-kind') box.set(name, value);
    }
    for (const child of children) box.append(child);
    box.validate();
    return box;
  }
}
