import type { Shape, TreeDecorator } from '../../src/public.js';

export class BoxTypeLabel implements TreeDecorator {
  decorate(shape: Shape | undefined): string {
    return shape?.kind === 'box' ? '(box)' : '';
  }
}
