import { EditorError } from '../domain/EditorError.js';
import type { SvgDocument } from '../domain/SvgDocument.js';
import type { ShapeProvider } from './ShapeProvider.js';
import type { Command } from './Command.js';
import type { AttributeHandler } from './AttributeHandler.js';
import type { TreeDecorator, EditorEvent, TreeContext } from './TreeDecorator.js';
import type { Contributions, Plugin, PluginContext, PluginManifest } from './Plugin.js';
import type { DirectoryReader } from './DirectoryReader.js';
import type { Shape } from '../domain/shapes/Shape.js';

function matchesManifest(declared: Contributions, actual: Required<Contributions>): boolean {
  if (!declared || typeof declared !== 'object' || Array.isArray(declared)) return false;
  if (Object.keys(declared).some(key => !Object.hasOwn(actual, key))) return false;
  return Object.entries(actual).every(([category, registered]) => {
    const names = Object.hasOwn(declared, category) ? declared[category as keyof Contributions] : [];
    if (!Array.isArray(names) || names.length !== registered.length) return false;
    const unique = new Set(names);
    return unique.size === names.length && registered.every(name => unique.has(name));
  });
}

export class ExtensionRegistry {
  private readonly shapes = new Map<string, ShapeProvider>();
  private readonly commands = new Map<string, Command>();
  private readonly attributes = new Map<string, AttributeHandler>();
  private readonly decorators = new Map<string, TreeDecorator>();
  constructor(private readonly report: (message: string) => void = () => undefined, private readonly directory?:DirectoryReader) {}
  getShape(name: string): ShapeProvider | undefined { return this.shapes.get(name); }
  getCommand(name: string): Command | undefined { return this.commands.get(name); }
  commandList(): readonly Command[] { return [...this.commands.values()]; }
  shapeSyntax(): readonly string[] { return [...this.shapes.values()].flatMap(provider=>provider.syntax ? [provider.syntax] : []); }
  async activate(plugin: Plugin, manifest: PluginManifest, options?: unknown): Promise<boolean> {
    const shapes = new Map<string, ShapeProvider>(), commands = new Map<string, Command>();
    const attributes = new Map<string, AttributeHandler>(), decorators = new Map<string, TreeDecorator>();
    let open = true;
    const add = <T>(category: string, base: Map<string, T>, staged: Map<string, T>, name: string, value: T): void => {
      if (!open) throw new EditorError('plugin registration is closed');
      if (typeof name !== 'string' || !name || /[\s\x00-\x1f]/.test(name)) throw new EditorError('invalid registration name');
      if (base.has(name) || staged.has(name)) throw new EditorError(`duplicate registration: ${category}/${name}`);
      staged.set(name, value);
    };
    const directory = this.directory;
    const context: PluginContext = {
      get directory() { if (!directory) throw new EditorError('directory service unavailable'); return directory; },
      createShape: (type,id,args)=>this.createShape(type,id,args),
      registerShape: (name, value) => {
        if (value.type !== name || typeof value.create !== 'function' || typeof value.read !== 'function' ||
          (value.validateContent !== undefined && typeof value.validateContent !== 'function') ||
          (value.syntax !== undefined && typeof value.syntax !== 'string')) throw new EditorError('invalid shape provider');
        add('shapes', this.shapes, shapes, name, value);
      },
      registerCommand: (name, value) => {
        if (value.name !== name || typeof value.syntax !== 'string' || !value.syntax.trim() || typeof value.execute !== 'function' ||
          !['query','edit','document','history'].includes(value.mode) || typeof value.requiresDocument !== 'boolean') throw new EditorError('invalid command contract');
        add('commands', this.commands, commands, name, value);
      },
      registerAttribute: (name, value) => {
        if (typeof value.handles !== 'function' || typeof value.apply !== 'function' ||
          (value.read !== undefined && typeof value.read !== 'function')) throw new EditorError('invalid attribute handler');
        add('attributes', this.attributes, attributes, name, value);
      },
      registerDecorator: (name, value) => {
        if (typeof value.decorate !== 'function' || (value.onEvent !== undefined && typeof value.onEvent !== 'function')) throw new EditorError('invalid tree decorator');
        add('decorators', this.decorators, decorators, name, value);
      },
    };
    try {
      if (typeof manifest?.name !== 'string' || !manifest.name.trim() ||
          !plugin || typeof plugin.activate !== 'function') throw new EditorError('invalid plugin contract');
      await plugin.activate(context, options);
      open = false;
      const actual = { shapes: [...shapes.keys()], commands: [...commands.keys()], decorators: [...decorators.keys()], attributes: [...attributes.keys()] };
      const { contributes: declared = {} } = manifest;
      if (!matchesManifest(declared, actual)) throw new EditorError(`plugin manifest mismatch: ${manifest.name} (declared: ${JSON.stringify(declared)}, registered: ${JSON.stringify(actual)})`);
      for (const [name,value] of shapes) this.shapes.set(name,value);
      for (const [name,value] of commands) this.commands.set(name,value);
      for (const [name,value] of attributes) this.attributes.set(name,value);
      for (const [name,value] of decorators) this.decorators.set(name,value);
      return true;
    } catch (error) {
      open = false;
      const reason = error instanceof Error ? error.message : String(error);
      const name = typeof manifest?.name === 'string' && manifest.name.trim() || '(unknown)';
      this.report('error: ' + (/^(duplicate registration:|plugin manifest mismatch:)/.test(reason) ? reason : `plugin failed to activate: ${name} (${reason})`).replace(/[\r\n]+/g, ' '));
      return false;
    }
  }
  applyAttribute(document: SvgDocument, id: string, attr: string, value: string): void {
    const shape = document.find(id);
    const matches: AttributeHandler[] = [];
    for (const handler of this.attributes.values()) {
      const probe = shape.clone(), before = this.shapeKey(probe);
      const matched = handler.handles(probe, attr);
      if (typeof matched !== 'boolean' || this.shapeKey(probe) !== before) throw new EditorError('attribute handles must be a pure boolean query');
      if (matched) matches.push(handler);
    }
    if (matches.length > 1) throw new EditorError(`conflicting attribute handlers: ${id}/${attr}`);
    if (matches[0]) matches[0].apply(document, id, attr, value);
    else shape.set(attr, value);
  }
  createShape(type:string,id:string,args:readonly string[]):Shape {
    const provider=this.shapes.get(type);
    if(!provider) throw new EditorError(`unknown shape type: ${type} (is the plugin loaded?)`);
    const shape=provider.create(id,args);
    if(shape.id!==id) throw new EditorError('shape provider changed the requested id');
    if (shape.kind !== type) throw new EditorError('shape provider changed the requested kind');
    shape.validate();return shape;
  }
  attributeValue(document: SvgDocument, id: string, attr: string): string | undefined {
    const shape = document.find(id);
    const matches = [...this.attributes.values()].filter(handler => handler.handles(shape.clone(), attr));
    if (matches.length > 1) throw new EditorError(`conflicting attribute handlers: ${id}/${attr}`);
    return matches[0]?.read?.(shape.clone(), attr) ?? (attr === 'text' ? shape.textContent : shape.getAttributes()[attr]);
  }
  private shapeKey(shape:Shape):string {
    return JSON.stringify([shape.id,shape.kind,shape.getSerializationAttributes(),shape.textContent,shape.children.map(child=>this.shapeKey(child))]);
  }
  prepareTree(context: TreeContext): (shapeId: string | undefined) => string {
    // One isolated view per extension per render. A lookup per row replaces a full tree scan.
    const views = [...this.decorators.entries()].map(([name, decorator]) => {
      const document = context.document.clone();
      const nodes = new Map(document.all().map(shape => [shape.id, shape]));
      const view: TreeContext = { document, savedDocument: context.savedDocument?.clone() };
      return { name, decorator, nodes, view };
    });
    return shapeId => views.map(({ name, decorator, nodes, view }) => {
      try {
        const token = decorator.decorate(shapeId === undefined ? undefined : nodes.get(shapeId), view);
        if (typeof token !== 'string' || /[\r\n]/.test(token)) throw new Error('expected a single-line string');
        return token;
      } catch (error) { throw new EditorError(`tree decorator failed: ${name} (${error instanceof Error ? error.message : String(error)})`); }
    }).filter(Boolean).map(token => ' ' + token).join('');
  }
  notify(event: EditorEvent): void {
    for (const [name, decorator] of this.decorators) {
      try { decorator.onEvent?.({ ...event, document: event.document.clone(), savedDocument: event.savedDocument?.clone() }); }
      catch (error) { this.report(`error: tree decorator event failed: ${name} (${error instanceof Error ? error.message : String(error)})`.replace(/[\r\n]+/g,' ')); }
    }
  }
}
