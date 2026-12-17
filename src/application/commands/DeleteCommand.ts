import type { SvgDocument } from '../../domain/SvgDocument.js';
import type { Command } from './Command.js';
import { CommandArguments } from './CommandArguments.js';

export class DeleteCommand implements Command {
  constructor(private readonly args: CommandArguments) {}
  execute(document: SvgDocument): string {
    this.args.count(1);
    const shape = document.find(this.args.at(0));
    document.delete(shape.id);
    return `${shape.kind}#${shape.id} deleted`;
  }
  undoMessage(before: SvgDocument): string {
    const shape = before.find(this.args.at(0));
    const parent = shape.parent!;
    return `${shape.kind}#${shape.id} restored into ${parent.parent ? `${parent.kind}#${parent.id}` : 'svg'}`;
  }
}
