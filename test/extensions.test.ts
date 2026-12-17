import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createHost} from '../src/host/bootstrap.js';
import {ExtensionRegistry} from '../src/extensions/ExtensionRegistry.js';
import type {Plugin,PluginManifest,PluginContext,TreeDecorator,AttributeHandler} from '../src/public.js';
import {BuiltinCommand} from '../src/host/BuiltinCommand.js';
import {Tokenizer} from '../src/cli/Tokenizer.js';

class TestPlugin implements Plugin {
  constructor(private readonly activatePlugin:(context:PluginContext)=>void) {}
  activate(context:PluginContext):void {this.activatePlugin(context);}
}
const query=(name:string)=>new BuiltinCommand(name,name,'query',false,()=>name);
test('invalid manifest values and prototype keys are rejected without publishing registrations', async () => {
  const errors: string[] = [];
  const registry = new ExtensionRegistry(message => errors.push(message));
  for (const invalid of [null, undefined, { name: 1 }, { name: '  ' }]) {
    assert.equal(await registry.activate(new TestPlugin(() => {}), invalid as unknown as PluginManifest), false);
    assert.match(errors.at(-1)!, /^error: plugin failed to activate:/);
  }
  for (const contributes of [null, [], false, { attributes: null }, { toString: [] }, { constructor: [] },
    JSON.parse('{"__proto__":[]}'), { commands: ['partial'], extra: [] }]) {
    const plugin = new TestPlugin(c => {
      if (contributes?.commands) c.registerCommand('partial', query('partial'));
    });
    assert.equal(await registry.activate(plugin, { name: 'invalid', contributes }), false);
    assert.match(errors.at(-1)!, /plugin manifest mismatch: invalid/);
    assert.equal(registry.getCommand('partial'), undefined);
  }
  assert.equal(await registry.activate(new TestPlugin(() => {}), { name: 'valid' }), true);
});
test('activation validates manifests and atomically rolls back every category',async()=>{
  const errors:string[]=[],registry=new ExtensionRegistry(message=>errors.push(message));
  assert.equal(await registry.activate(new TestPlugin(ctx=>ctx.registerCommand('good',query('good'))),{name:'ok',contributes:{commands:['good']}}),true);
  for(const [action,manifest,expected] of [
    [(ctx:PluginContext)=>{ctx.registerCommand('partial',query('partial'));throw new Error('boom');},{name:'throws',contributes:{commands:['partial']}},/failed to activate: throws/],
    [(ctx:PluginContext)=>ctx.registerCommand('partial',query('partial')),{name:'mismatch',contributes:{commands:['other']}},/manifest mismatch/],
    [(ctx:PluginContext)=>{ctx.registerCommand('partial',query('partial'));ctx.registerCommand('good',query('good'));},{name:'duplicate',contributes:{commands:['partial','good']}},/duplicate registration: commands\/good/],
  ] as const) {
    assert.equal(await registry.activate(new TestPlugin(action),manifest),false);
    assert.match(errors.at(-1)!,expected);
    assert.equal(registry.getCommand('partial'),undefined);
    assert.ok(registry.getCommand('good'));
  }
  let context:PluginContext|undefined;
  await registry.activate(new TestPlugin(ctx=>{context=ctx;}),{name:'empty'});
  assert.throws(()=>context!.registerCommand('late',query('late')),/closed/);
});
test('attribute handlers use draft transactions; conflicts and partial failures preserve redo and notifications',async()=>{
  const host=await createHost(),tokenizer=new Tokenizer(),run=(s:string)=>host.editor.execute(tokenizer.parse(s));
  let events=0;
  const decorator:TreeDecorator={decorate:()=>'',onEvent:()=>{events++;}};
  await host.registry.activate(new TestPlugin(ctx=>ctx.registerDecorator('events',decorator)),{name:'events',contributes:{decorators:['events']}});
  await run('init');await run('create text t 0 0 "old"');await run('set t text "new"');await run('undo');
  const before=await run('tree'),count=events;
  const broken:AttributeHandler={handles:(_shape,attr)=>attr==='label',apply:(doc,id)=>{doc.find(id).set('text','partial');throw new Error('handler broke');}};
  await host.registry.activate(new TestPlugin(ctx=>ctx.registerAttribute('broken',broken)),{name:'broken',contributes:{attributes:['broken']}});
  await assert.rejects(run('set t label bad'),/handler broke/);
  assert.equal(await run('tree'),before);assert.equal(events,count);
  await run('redo');assert.match(await run('show t'),/text="new"/);
  await host.registry.activate(new TestPlugin(ctx=>ctx.registerAttribute('second',broken)),{name:'second',contributes:{attributes:['second']}});
  await assert.rejects(run('set t label bad'),/conflicting attribute handlers/);
  await assert.rejects(run('set t unknown bad'),/unknown attribute/);
});
test('successful custom attribute mutation is one undo unit, ordinary attributes use fallback',async()=>{
  const host=await createHost(),run=(s:string)=>host.editor.execute(new Tokenizer().parse(s));
  const handler:AttributeHandler={handles:(_s,a)=>a==='label',apply:(d,id,v)=>{d.find(id).set('text',v);d.find(id).set('fill','red');},read:s=>s.textContent};
  await host.registry.activate(new TestPlugin(c=>c.registerAttribute('label',handler)),{name:'label',contributes:{attributes:['label']}});
  await run('init');await run('create text t 1 2 "old"');const before=await run('tree');
  await run('set t label "new"');const after=await run('tree');
  assert.match(await run('undo'),/label="old"/);assert.equal(await run('tree'),before);
  await run('redo');assert.equal(await run('tree'),after);
  await run('set t x 3');assert.match(await run('show t'),/x=3/);
});
test('decorators compose in registration order, cover root/subtree, and have isolated contexts',async()=>{
  const host=await createHost(),run=(s:string)=>host.editor.execute(new Tokenizer().parse(s));
  await run('init');await run('create g scene');
  for(const token of ['one','two']) await host.registry.activate(new TestPlugin(c=>c.registerDecorator(token,{decorate:()=>token})),{name:token,contributes:{decorators:[token]}});
  assert.equal(await run('tree'),'svg (800x600) one two\n└── g#scene one two');
  assert.equal(await run('tree scene'),'g#scene one two');
  await host.registry.activate(new TestPlugin(c=>c.registerDecorator('bad',{decorate:()=> 'bad\nline'})),{name:'bad',contributes:{decorators:['bad']}});
  await assert.rejects(run('tree'),/single-line string/);
});
test('command errors after edit roll back transaction and no success event leaks',async()=>{
  const host=await createHost(),run=(s:string)=>host.editor.execute(new Tokenizer().parse(s));
  await run('init');await run('create rect r 1 2 3 4');await run('move r 2 0');await run('undo');
  const before=await run('tree');
  await host.registry.activate(new TestPlugin(ctx=>ctx.registerCommand('broken',new BuiltinCommand('broken','broken','edit',true,(_a,c)=>{
    c.edit({execute:d=>{d.find('r').move(10,0);return 'changed';},undoMessage:()=> 'undo'});
    throw new Error('post edit error');
  }))),{name:'broken',contributes:{commands:['broken']}});
  await assert.rejects(run('broken'),/post edit error/);assert.equal(await run('tree'),before);
  await run('redo');assert.match(await run('show r'),/x=3/);
});

test('a failed activation leaves no shapes, decorators or attribute handlers behind',async()=>{
  const host=await createHost();
  const register=(ctx:PluginContext)=>{
    ctx.registerShape('sample',{type:'sample',syntax:'create sample <id>',create:()=>{throw new Error('fixture');},read:()=>{throw new Error('fixture');}});
    ctx.registerDecorator('sample-tag',{decorate:()=> 'sample'});
    ctx.registerAttribute('sample-attr',{handles:()=>false,apply:()=>{}});
  };
  assert.equal(await host.registry.activate(new TestPlugin(ctx=>{register(ctx);throw new Error('rollback');}),{name:'bad',contributes:{shapes:['sample'],decorators:['sample-tag'],attributes:['sample-attr']}}),false);
  assert.equal(host.registry.getShape('sample'),undefined);
  assert.equal(await host.registry.activate(new TestPlugin(register),{name:'good',contributes:{shapes:['sample'],decorators:['sample-tag'],attributes:['sample-attr']}}),true);
  assert.match(await host.editor.execute(['help']),/create sample <id>/);
});
test('attribute handles mutations are rejected without touching document or history',async()=>{
  const host=await createHost(),run=(s:string)=>host.editor.execute(new Tokenizer().parse(s));
  await run('init');await run('create text t 0 0 "old"');
  await host.registry.activate(new TestPlugin(ctx=>ctx.registerAttribute('impure',{handles:shape=>{shape.set('text','mutated');return true;},apply:()=>{}})),{name:'impure',contributes:{attributes:['impure']}});
  await assert.rejects(run('set t text new'),/pure boolean query/);
  assert.match(await run('show t'),/text="old"/);
  await run('undo');assert.equal(await run('tree'),'svg (800x600)');
});
