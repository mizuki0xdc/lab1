import type { SvgDocument } from '../../domain/SvgDocument.js';
import type { Command } from './Command.js';
import { CommandArguments } from './CommandArguments.js';

export class ReorderCommand implements Command {
  constructor(private readonly args: CommandArguments, private readonly front: boolean) {}
  undoMessage(before: SvgDocument): string {
    const shape = before.find(this.args.at(0));
    return `${shape.kind}#${shape.id} restored to its previous sibling position`;
  }
  execute(document: SvgDocument): string {
    this.args.count(1);
    document.reorder(this.args.at(0), this.front);
    const shape = document.find(this.args.at(0));
    return `${shape.kind}#${shape.id} moved to ${this.front ? 'front' : 'back'}`;
  }
}
