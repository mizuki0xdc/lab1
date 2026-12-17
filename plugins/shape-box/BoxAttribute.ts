import type { AttributeHandler, Shape, SvgDocument } from '../../src/public.js';
import { Box } from './Box.js';

export class BoxAttribute implements AttributeHandler {
  constructor(private readonly key: 'fill' | 'label') {}

  handles(shape: Shape, attribute: string): boolean {
    return shape instanceof Box && attribute === this.key;
  }

  read(shape: Shape): string | undefined {
    return Box.from(shape).readPart(this.key);
  }

  apply(draft: SvgDocument, id: string, _attribute: string, value: string): void {
    Box.from(draft.find(id)).setPart(this.key, value);
  }
}
