import type { SvgDocument } from '../../domain/SvgDocument.js';
import { ShapeFactory } from '../ShapeFactory.js';
import type { Command } from './Command.js';
import { CommandArguments } from './CommandArguments.js';

export class CreateCommand implements Command {
  constructor(private readonly args: CommandArguments, private readonly factory: ShapeFactory) {}
  undoMessage(): string { return `${this.args.at(0)}#${this.args.at(1)} deleted`; }
  execute(document: SvgDocument): string {
    this.args.count(2, Infinity);
    const type = this.args.at(0);
    const id = this.args.at(1);
    const params = [...this.args.rest(2)];
    let parent: string | undefined;
    if (params.length >= 2 && params.at(-2) === 'in') {
      parent = params.pop()!;
      params.pop();
    }
    document.assertAvailable(id);
    const shape = this.factory.create(type, id, params);
    document.add(shape, parent);
    return shape.creationSummary(parent);
  }
}
