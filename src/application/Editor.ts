import { EditorError } from '../domain/EditorError.js';
import { SvgDocument } from '../domain/SvgDocument.js';
import { EditorSession } from './EditorSession.js';
import { History } from './History.js';
import { ShapeFactory } from './ShapeFactory.js';
import { TreeFormatter } from './TreeFormatter.js';
import type { DocumentStore } from './ports/DocumentStore.js';
import type { Command } from './commands/Command.js';
import { CommandArguments } from './commands/CommandArguments.js';
import type { ExecutionContext } from '../extensions/ExecutionContext.js';
import type { EditorEvent } from '../extensions/TreeDecorator.js';
import type { Command as PluginCommand } from '../extensions/Command.js';

export class Editor implements ExecutionContext {
  private readonly session = new EditorSession();
  private readonly history = new History(this.session);
  private readonly formatter: TreeFormatter;
  private savedDocument: SvgDocument | undefined;
  private activeMode: PluginCommand['mode'] | undefined;
  private pendingEvents: EditorEvent[] = [];
  private pendingSave?: { path: string; document: SvgDocument };
  private editCount=0;
  private readonly usage: readonly string[];
  constructor(private readonly store: DocumentStore, private readonly factory: ShapeFactory, usage: readonly string[] = []) {
    this.formatter = new TreeFormatter(factory.registry);
    this.usage = usage;
  }
  async execute(tokens: readonly string[]): Promise<string> {
    const name = tokens[0];
    if (!name) return '';
    const handler = this.factory.registry.getCommand(name);
    if (!handler) throw new EditorError(`unknown command: ${name}`);
    if (this.activeMode) throw new EditorError('concurrent or recursive command execution is not supported');
    if (handler.requiresDocument) this.session.document();
    // Document operations replace the session's version. Edits and resizing use drafts.
    const session = this.session.checkpoint();
    const saved = this.savedDocument;
    const history = handler.mode === 'query' ? undefined : this.history.checkpoint();
    this.activeMode = handler.mode;
    this.pendingEvents=[];this.editCount=0;
    try {
      const result = await handler.execute(tokens.slice(1), this);
      if (typeof result !== 'string') throw new EditorError('command must return a string');
      if (this.pendingSave) await this.store.write(this.pendingSave.path, this.pendingSave.document);
      for(const event of this.pendingEvents) this.factory.registry.notify(event);
      return result;
    } catch(error) {
      this.session.rollback(session);
      this.savedDocument = saved;
      if (history) this.history.rollback(history);
      throw error instanceof EditorError ? error : new EditorError(`plugin command failed: ${name} (${error instanceof Error ? error.message : String(error)})`);
    } finally {
      this.activeMode = undefined;
      this.pendingEvents = [];
      this.pendingSave = undefined;
    }
  }
  document(): SvgDocument { return this.session.document().clone(); }
  private requireMode(mode: PluginCommand['mode']): void {
    if (this.activeMode !== mode) throw new EditorError(`operation requires ${mode} command policy`);
  }
  private notify(kind: EditorEvent['kind']): void {
    this.pendingEvents.push({ kind, document: this.session.document().clone(), savedDocument: this.savedDocument?.clone() });
  }
  edit(command: Command): string {
    this.requireMode('edit');
    if(++this.editCount>1) throw new EditorError('one command must contain exactly one edit transaction');
    const result = this.history.execute(command);
    this.notify('edit');
    return result;
  }
  init(values: readonly string[]): string {
    this.requireMode('document');
    const args = new CommandArguments(values); args.count(0,2);
    const document = new SvgDocument(values[0] === undefined ? 800 : args.number(0), values[1] === undefined ? 600 : args.number(1));
    this.session.replace(document);
    this.savedDocument = undefined;
    this.history.afterDocumentCommand(); this.notify('init');
    return `canvas ${document.width}x${document.height} created`;
  }
  private sameDestination(left: string, right: string): boolean | Promise<boolean> {
    return left === right || (this.store.sameDestination?.(left, right) ?? false);
  }
  async read(values: readonly string[]): Promise<string> {
    this.requireMode('document');
    const args = new CommandArguments(values); args.count(1);
    const path = args.at(0);
    const transaction = this.pendingEvents;
    const staged = this.pendingSave;
    const { document, warnings } = staged && await this.sameDestination(staged.path, path)
      ? { document: staged.document.clone(), warnings: [] }
      : await this.store.read(path);
    if (transaction !== this.pendingEvents) throw new EditorError('document command has ended');
    document.validate();
    this.session.replace(document, path); this.savedDocument = document.clone();
    this.history.afterDocumentCommand(); this.notify('read');
    return [...warnings, `read ${path} (${document.all().length} elements)`].join('\n');
  }
  async save(values: readonly string[]): Promise<string> {
    this.requireMode('document');
    const args = new CommandArguments(values); args.count(0,1);
    const document = this.session.document(), path = values[0] ?? this.session.path;
    if (!path) throw new EditorError('no file path. use save <file.svg>');
    // FileDocumentStore can atomically replace one file. Do not publish it before the command succeeds.
    const staged = this.pendingSave;
    if (staged && !(await this.sameDestination(staged.path, path))) {
      throw new EditorError('a document command can save only one destination');
    }
    if (staged !== this.pendingSave) throw new EditorError('staged save changed or command ended');
    this.savedDocument = document.clone();
    this.pendingSave = { path: staged?.path ?? path, document: this.savedDocument };
    this.session.savedTo(path);
    this.history.afterDocumentCommand(); this.notify('save');
    return `saved to ${path} (${document.all().length} elements)`;
  }
  canvas(values: readonly string[]): string {
    let document = this.session.document();
    const args = new CommandArguments(values);
    args.count(0,2);
    if (values.length) {
      this.requireMode('document'); args.count(2);
      document = document.clone();
      document.resize(args.number(0), args.number(1));
      this.session.restore(document);
      this.history.afterDocumentCommand(); this.notify('canvas');
    }
    return `canvas ${document.width}x${document.height}`;
  }
  tree(id?: string): string { return this.formatter.tree(this.session.document(), id, this.savedDocument); }
  show(id: string): string { return this.formatter.show(this.session.document(), id); }
  help(): string { return [...this.factory.registry.commandList().map(command => command.syntax), ...this.factory.registry.shapeSyntax(), ...this.usage].join('\n'); }
  undo(): string { this.requireMode('history'); const result=this.history.undo(); this.notify('undo'); return result; }
  redo(): string { this.requireMode('history'); const result=this.history.redo(); this.notify('redo'); return result; }
}
