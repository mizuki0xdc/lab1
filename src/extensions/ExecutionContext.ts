import type { SvgDocument } from '../domain/SvgDocument.js';
import type { Command as EditCommand } from '../application/commands/Command.js';
export interface ExecutionContext {
  document(): SvgDocument;
  edit(command: EditCommand): string;
  init(args: readonly string[]): string;
  read(args: readonly string[]): Promise<string>;
  /** Stage one destination. Equivalent file paths share the latest snapshot until commit. */
  save(args: readonly string[]): Promise<string>;
  canvas(args: readonly string[]): string;
  tree(id?: string): string;
  show(id: string): string;
  help(): string;
  undo(): string;
  redo(): string;
}
