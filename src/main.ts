import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { Repl } from './cli/Repl.js';
import { createHost } from './host/bootstrap.js';
import { PluginLoader } from './host/PluginLoader.js';
const args=process.argv.slice(2);
const report=(message:string):void=>{process.stderr.write(message.replace(/[\r\n]+/g,' ')+'\n');};
if(args.length && !(args.length===2 && args[0]==='--config')) {
  report('error: usage: cli [--config <file>]');process.exitCode=1;
} else {
  const host=await createHost({report});
  if (args.length === 0) {
    const require = createRequire(import.meta.url);
    const { default: dir } = await import('../plugins/command-dir/activate.js');
    await host.registry.activate(dir, require('../plugins/command-dir/package.json'));
    const { default: stats } = await import('../plugins/command-stats/activate.js');
    await host.registry.activate(stats, require('../plugins/command-stats/package.json'));
    const { default: box } = await import('../plugins/shape-box/index.js');
    await host.registry.activate(box, require('../plugins/shape-box/package.json'));
    const { default: star } = await import('../plugins/tree-modified-star/index.js');
    await host.registry.activate(star, require('../plugins/tree-modified-star/package.json'));
  } else {
    await new PluginLoader(host.registry, report).loadConfig(resolve(args[1]!));
  }
  await new Repl(host.editor).run();
}
