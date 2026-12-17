import { EditorError } from '../../src/public.js';
import type { Command, ExecutionContext } from '../../src/public.js';

export class StatsCommand implements Command {
  readonly name = 'stats';
  readonly syntax = 'stats';
  readonly requiresDocument = true;
  readonly mode = 'query';

  execute(args: readonly string[], context: ExecutionContext): string {
    if (args.length) throw new EditorError('stats does not accept arguments');
    const counts = new Map<string, number>();
    let containers = 0, total = 0;
    for (const shape of context.document().all()) {
      if (shape.isContainer) {
        containers++;
      } else {
        total++;
        counts.set(shape.kind, (counts.get(shape.kind) ?? 0) + 1);
      }
    }
    return [...Array.from(counts, ([type, count]) => `${type}: ${count}`),
      `(total ${total}, containers ${containers})`].join('  ');
  }
}
