import { EditorError } from '../../domain/EditorError.js';
import type { SvgDocument } from '../../domain/SvgDocument.js';
import type { Command } from './Command.js';
import { CommandArguments } from './CommandArguments.js';

export class ScaleCommand implements Command {
  constructor(private readonly args: CommandArguments) {}
  undoMessage(before: SvgDocument): string {
    const shape = before.find(this.args.at(0));
    return `${shape.kind}#${shape.id} scale restored: ${shape.geometrySummary() || 'whole subtree'}`;
  }
  execute(document: SvgDocument): string {
    this.args.count(2);
    const factor = this.args.number(1);
    if (factor <= 0) throw new EditorError('scale factor must be positive');
    const shape = document.find(this.args.at(0));
    shape.scale(factor);
    return `${shape.kind}#${shape.id} scaled by ${factor}: ${shape.geometrySummary() || 'whole subtree'}`;
  }
}
