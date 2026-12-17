import type { Plugin, PluginContext } from '../../src/public.js';
import { BoxProvider } from './BoxProvider.js';
import { BoxAttribute } from './BoxAttribute.js';
import { BoxTypeLabel } from './BoxTypeLabel.js';

export class BoxPlugin implements Plugin {
  activate(context: PluginContext): void {
    context.registerShape('box', new BoxProvider(context));
    context.registerAttribute('box-fill', new BoxAttribute('fill'));
    context.registerAttribute('box-label', new BoxAttribute('label'));
    context.registerDecorator('box-type-label', new BoxTypeLabel());
  }
}
