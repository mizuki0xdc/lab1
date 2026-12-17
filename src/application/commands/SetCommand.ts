import type { SvgDocument } from '../../domain/SvgDocument.js';
import type { Command } from './Command.js';
import { CommandArguments } from './CommandArguments.js';

export class SetCommand implements Command {
  constructor(private readonly args: CommandArguments,
    private readonly apply: (document: SvgDocument, id: string, attr: string, value: string) => void = (document,id,attr,value) => document.find(id).set(attr,value),
    private readonly readValue?: (document: SvgDocument, id: string, attr: string) => string | undefined) {}
  execute(document: SvgDocument): string {
    this.args.count(3);
    const shape = document.find(this.args.at(0));
    this.apply(document, shape.id, this.args.at(1), this.args.at(2));
    return shape.attributeSummary(this.args.at(1), this.args.at(2), false);
  }
  undoMessage(before: SvgDocument): string {
    const shape = before.find(this.args.at(0));
    const attr = this.args.at(1);
    const value = this.readValue ? this.readValue(before, shape.id, attr) : attr === 'text' ? shape.textContent : shape.getAttributes()[attr];
    return shape.attributeSummary(attr, value, true);
  }
}
