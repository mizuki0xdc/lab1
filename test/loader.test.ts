import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve,sep,basename} from 'node:path';
import {createHost} from '../src/host/bootstrap.js';
import {PluginLoader} from '../src/host/PluginLoader.js';

test('package names resolve from the config directory with import, dual and require-only exports', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'svg package-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const errors: string[] = [];
  const report = (message: string) => errors.push(message);
  const { registry, editor } = await createHost({ report });
  const packages = [
    ['only', { import: './module.mjs' }],
    ['dual', { import: './module.mjs', require: './legacy.cjs' }],
    ['legacy', { require: './legacy.cjs' }],
    ['broken', { import: './module.mjs' }],
  ] as const;
  for (const [name, exports] of packages) {
    const folder = join(dir, 'node_modules', '@sample', name);
    await mkdir(folder, { recursive: true });
    await writeFile(join(folder, 'package.json'), JSON.stringify({
      name: '@sample/' + name, exports, contributes: { commands: [name] },
    }));
    const plugin = (value: string) => `({activate(c) { c.registerCommand('${name}', {
      name: '${name}', syntax: '${name}', mode: 'query', requiresDocument: false, execute() { return '${value}' }
    }) }})`;
    await writeFile(join(folder, 'module.mjs'), name === 'broken'
      ? "import './missing-transitive.mjs';" : 'export default ' + plugin('esm'));
    await writeFile(join(folder, 'legacy.cjs'), 'module.exports = ' + plugin('cjs'));
  }
  const config = join(dir, 'config.json');
  const plugins = ['absent', 'broken', 'only', 'dual', 'legacy'].map(name => ({ module: '@sample/' + name }));
  await writeFile(config, '\ufeff' + JSON.stringify({ plugins }));
  await new PluginLoader(registry, report).loadConfig(config);
  assert.equal(errors.length, 2);
  assert.equal(errors[0], 'error: plugin not found: @sample/absent');
  assert.match(errors[1]!, /^error: plugin failed to activate: @sample\/broken .*missing-transitive/);
  assert.equal(await editor.execute(['only']), 'esm');
  assert.equal(await editor.execute(['dual']), 'esm');
  assert.equal(await editor.execute(['legacy']), 'cjs');
});

test('loader diagnoses all failures, rolls back registrations, skips disabled and continues',async()=>{
  const directory=await mkdtemp(join(tmpdir(),'svg-loader-'));
  try {
    const errors:string[]=[],host=await createHost({report:m=>errors.push(m)}),loader=new PluginLoader(host.registry,m=>errors.push(m));
    const writeModule=async(name:string,body:string,commands:string[])=>{
      const path=join(directory,name);await mkdir(path);
      await writeFile(join(path,'package.json'),JSON.stringify({name,main:'index.mjs',type:'module',contributes:{commands}}));
      await writeFile(join(path,'index.mjs'),body);
    };
    const command=(name:string)=>`{name:'${name}',syntax:'${name}',mode:'query',requiresDocument:false,execute(){return 'works'}}`;
    await writeModule('no-default','export const unused=1;',[]);
    await writeModule('mismatch',`export default new class {activate(c){c.registerCommand('wrong',${command('wrong')})}};`,['declared']);
    await writeModule('throws',`export default new class {activate(c){c.registerCommand('partial',${command('partial')});throw new Error('boom')}};`,['partial']);
    await writeModule('duplicate',`export default new class {activate(c){c.registerCommand('partial',${command('partial')});c.registerCommand('help',${command('help')})}};`,['partial','help']);
    await writeModule('dependency',"import './missing-dependency.mjs'; export default {};",[]);
    await writeModule('valid',`export default new class {activate(c,options){c.registerCommand('valid', {...${command('valid')},execute(){return options.value}})}};`,['valid']);
    const config=join(directory,'plugins.config.json');
    await writeFile(config,JSON.stringify({plugins:[
      {module:'./disabled-missing',enabled:false},{module:'./missing'},{module:'./no-default'},
      {module:'./mismatch'},{module:'./throws'},{module:'./duplicate'},{module:'./dependency'},
      {module:'./valid',options:{value:'options received'}},
    ]}));
    await loader.loadConfig(config);
    assert.equal(errors.length,6);
    assert.match(errors[0]!,/^error: plugin not found: .\/missing$/);
    assert.match(errors[1]!,/^error: plugin has no default export:/);
    assert.match(errors[2]!,/^error: plugin manifest mismatch:/);
    assert.match(errors[3]!,/^error: plugin failed to activate: throws/);
    assert.equal(errors[4],'error: duplicate registration: commands/help');
    assert.match(errors[5]!,/^error: plugin failed to activate: dependency/);
    for(const name of ['wrong','partial']) assert.equal(host.registry.getCommand(name),undefined);
    assert.equal(await host.editor.execute(['valid']),'options received');
    assert.match(await host.editor.execute(['help']),/valid/);
    for(const invalid of ['{','{}','{"plugins":[{"module":3}]}','{"plugins":[{"module":"valid","enabled":"no"}]}']) {
      await writeFile(config,invalid);await loader.loadConfig(config);
      assert.equal(errors.at(-1),'error: invalid plugin config');
      assert.equal(await host.editor.execute(['valid']),'options received');
    }
  } finally {
    assert.ok(resolve(directory).startsWith(resolve(tmpdir())+sep) && basename(directory).startsWith('svg-loader-'));
    await rm(directory,{recursive:true,force:true});
  }
});
