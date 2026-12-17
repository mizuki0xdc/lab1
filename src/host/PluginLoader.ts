import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname,isAbsolute,resolve,join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { resolve as resolveImport } from 'import-meta-resolve';
import type { ExtensionRegistry } from '../extensions/ExtensionRegistry.js';
import type { Plugin,PluginManifest } from '../extensions/Plugin.js';

function resolveEntry(specifier: string, configPath: string): string {
  const parent = pathToFileURL(resolve(configPath));
  // Local plugin directories may use package.json main. Bare names prefer Node's import conditions.
  if (!specifier.startsWith('.') && !isAbsolute(specifier)) {
    try {
      return fileURLToPath(resolveImport(specifier, parent.href));
    } catch (error) {
      // A package may expose only the require condition.
      if ((error as NodeJS.ErrnoException).code !== 'ERR_PACKAGE_PATH_NOT_EXPORTED') throw error;
    }
  }
  return createRequire(parent).resolve(specifier);
}

export class PluginLoader {
  constructor(private readonly registry:ExtensionRegistry,private readonly report:(message:string)=>void) {}
  async loadConfig(configPath:string):Promise<void> {
    let entries:Array<{module:string;enabled?:boolean;options?:unknown}>;
    try {
      const config=JSON.parse((await readFile(configPath,'utf8')).replace(/^\uFEFF/, '')) as Record<string,unknown>;
      if(!config || !Array.isArray(config.plugins)) throw new Error();
      entries=config.plugins;
      if(!entries.every(item=>item && typeof item.module==='string' && item.module.length>0 &&
        (item.enabled===undefined || typeof item.enabled==='boolean'))) throw new Error();
    } catch { this.report('error: invalid plugin config');return; }
    for(const entry of entries) if(entry.enabled!==false) await this.loadModule(entry.module,configPath,entry.options);
  }
  async loadModule(module:string,configPath:string,options?:unknown):Promise<void> {
    let filename:string;
    try { filename=resolveEntry(module, configPath); }
    catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (code === 'MODULE_NOT_FOUND' || code === 'ERR_MODULE_NOT_FOUND') {
        this.report(`error: plugin not found: ${module}`);
      } else {
        this.report(`error: plugin failed to activate: ${module} (${error instanceof Error ? error.message : String(error)})`.replace(/[\r\n]+/g, ' '));
      }
      return;
    }
    let name=module;
    try {
      let folder=dirname(filename),manifest:PluginManifest|undefined;
      while(true) {
        try { manifest=JSON.parse(await readFile(join(folder,'package.json'),'utf8')) as PluginManifest;break; }
        catch(error) { if((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; }
        const parent=dirname(folder);if(parent===folder) break;folder=parent;
      }
      if(!manifest || typeof manifest.name!=='string') throw new Error('plugin package.json is missing a name');
      name=manifest.name;
      const loaded=await import(pathToFileURL(filename).href) as {default?:Plugin};
      if(loaded.default===undefined) { this.report(`error: plugin has no default export: ${module}`);return; }
      await this.registry.activate(loaded.default,manifest,options);
    } catch(error) {
      this.report(`error: plugin failed to activate: ${name} (${error instanceof Error ? error.message : String(error)})`.replace(/[\r\n]+/g,' '));
    }
  }
}
