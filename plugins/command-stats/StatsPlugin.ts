import type { Plugin, PluginContext } from '../../src/public.js';
import { StatsCommand } from './StatsCommand.js';

export class StatsPlugin implements Plugin {
  activate(context: PluginContext): void {
    context.registerCommand('stats', new StatsCommand());
  }
}
