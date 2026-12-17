import { ExtensionRegistry } from '../extensions/ExtensionRegistry.js';
import { createRequire } from 'node:module';
import builtinShapes from '../../plugins/builtin-shapes/index.js';
import type { PluginManifest } from '../public.js';
import { BuiltinCommandsPlugin } from './BuiltinCommandsPlugin.js';
import { ShapeFactory } from '../application/ShapeFactory.js';
import { Editor } from '../application/Editor.js';
import { SvgCodec } from '../infrastructure/SvgCodec.js';
import { FileDocumentStore } from '../infrastructure/FileDocumentStore.js';
import type { DocumentStore } from '../application/ports/DocumentStore.js';
import { NodeDirectoryReader } from '../infrastructure/NodeDirectoryReader.js';
import type { DirectoryReader } from '../extensions/DirectoryReader.js';

export const baselineUsage = [
  '', 'New drawing (init creates an empty canvas):',
  '  init 800 600', '  create circle c1 100 100 20 red', '  save preview.svg',
  '', 'Edit an existing drawing:',
  '  read preview.svg', '  tree', '  delete c1', '  save',
  '', 'Opening an SVG in VS Code does not load it into this CLI.',
  'After restarting, use read <file.svg> to continue editing.',
  'Save changes before refreshing the SVG preview.',
  'save without a path uses the read path, or the first successful save path after init.',
  'Saving another copy does not change that default path.',
  'Successful init/read/save or canvas resize blocks undo/redo until the next edit.',
];
const shapesManifest: PluginManifest = createRequire(import.meta.url)('../../plugins/builtin-shapes/package.json');
export async function createFactory(registry = new ExtensionRegistry()):Promise<ShapeFactory> {
  const ok = await registry.activate(builtinShapes, shapesManifest);
  if(!ok) throw new Error('baseline shape activation failed');
  return new ShapeFactory(registry);
}
export async function createHost(options:{report?:(message:string)=>void;store?:DocumentStore;directory?:DirectoryReader}={}) {
  const registry=new ExtensionRegistry(options.report,options.directory ?? new NodeDirectoryReader()),factory=await createFactory(registry);
  const ok=await registry.activate(new BuiltinCommandsPlugin(factory,registry),{name:'baseline-commands',contributes:{
    commands:['init','read','save','canvas','create','delete','move','scale','set','group','ungroup','addto','front','back','tree','show','help','undo','redo']}});
  if(!ok) throw new Error('baseline command activation failed');
  const editor=new Editor(options.store ?? new FileDocumentStore(new SvgCodec(factory)),factory,baselineUsage);
  return {registry,factory,editor};
}
