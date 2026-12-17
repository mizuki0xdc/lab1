import type { Plugin, PluginContext } from '../../src/public.js';
import { ModifiedStar } from './ModifiedStar.js';

export class ModifiedStarPlugin implements Plugin {
  activate(context: PluginContext): void {
    context.registerDecorator('modified-star', new ModifiedStar());
  }
}
