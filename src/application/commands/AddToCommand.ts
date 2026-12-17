import type { SvgDocument } from '../../domain/SvgDocument.js';
import type { Command } from './Command.js';
import { CommandArguments } from './CommandArguments.js';

export class AddToCommand implements Command {
  constructor(private readonly args: CommandArguments) {}
  undoMessage(before: SvgDocument): string {
    const shape = before.find(this.args.at(1)), parent = shape.parent!;
    return `${shape.kind}#${shape.id} restored into ${parent.parent ? `${parent.kind}#${parent.id}` : 'svg'} at its previous position`;
  }
  execute(document: SvgDocument): string {
    this.args.count(2);
    document.addTo(this.args.at(0), this.args.at(1));
    const shape = document.find(this.args.at(1));
    return `${shape.kind}#${shape.id} moved into ${shape.parent!.kind}#${this.args.at(0)}`;
  }
}
