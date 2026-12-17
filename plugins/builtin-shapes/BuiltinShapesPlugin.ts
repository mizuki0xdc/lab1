import { Group } from '../../src/public.js';
import type { Plugin, PluginContext } from '../../src/public.js';
import { BuiltinProvider } from './BuiltinProvider.js';
import { Rect } from './Rect.js';
import { Circle } from './Circle.js';
import { Ellipse } from './Ellipse.js';
import { Line } from './Line.js';
import { Text } from './Text.js';

export class BuiltinShapesPlugin implements Plugin {
  activate(context: PluginContext): void {
    const providers = [
      new BuiltinProvider('rect', Rect),
      new BuiltinProvider('circle', Circle),
      new BuiltinProvider('ellipse', Ellipse),
      new BuiltinProvider('line', Line),
      new BuiltinProvider('text', Text, 'text'),
      new BuiltinProvider('g', Group, 'elements'),
    ];
    for (const provider of providers) context.registerShape(provider.type, provider);
  }
}
