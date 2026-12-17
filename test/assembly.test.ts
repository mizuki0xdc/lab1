import assert from 'node:assert/strict';
import {test} from 'node:test';
import {spawnSync} from 'node:child_process';
import {mkdtemp,mkdir,writeFile,readFile,rm,symlink} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve,sep,basename} from 'node:path';
import {fileURLToPath} from 'node:url';

const project=fileURLToPath(new URL('..',import.meta.url));
const run=(main:string,cwd:string,input:string,args:string[]=[])=>{
  const result=spawnSync(process.execPath,['--import',import.meta.resolve('tsx'),main,...args],{cwd,input,encoding:'utf8',timeout:20000});
  assert.ifError(result.error);assert.equal(result.status,0,result.stderr);return {stdout:result.stdout,stderr:result.stderr};
};
test('code and configuration assemblies produce byte-identical dir output in a fixed directory',async()=>{
  const directory=await mkdtemp(join(tmpdir(),'svg-assembly-'));
  try {
    await mkdir(join(directory,'folder'));await writeFile(join(directory,'.hidden'),'x');await writeFile(join(directory,'file.txt'),'x');
    const main=join(project,'src/main.ts'),input='dir\ninit\ncreate rect r 1 2 3 4\nstats\nundo\ndir\nstats\nredo\nshow r\n';
    const code=run(main,directory,input),config=run(main,directory,input,['--config',join(project,'plugins.config.json')]);
    assert.deepEqual(config,code);
    for (const args of [[], ['--config',join(project,'plugins.config.json')]]) {
      const help = run(main,directory,'help\n',args);
      assert.match(help.stdout,/^dir$/m);
      assert.match(help.stdout,/^stats$/m);
    }
    assert.match(code.stdout,/rect: 1  \(total 1, containers 0\)/);
    assert.match(code.stdout,/\[DIR\]  folder\r?\n\[FILE\]  .hidden\r?\n\[FILE\]  file.txt/);
    assert.equal(code.stderr,'');
    const disabled=run(main,directory,'dir\nstats\nhelp\n',['--config',join(project,'plugins.disabled.json')]);
    assert.equal(disabled.stderr.trim(),'error: unknown command: dir\nerror: unknown command: stats');
    assert.doesNotMatch(disabled.stdout,/^(dir|stats)$/m);
  } finally {
    assert.ok(resolve(directory).startsWith(resolve(tmpdir())+sep) && basename(directory).startsWith('svg-assembly-'));
    await rm(directory,{recursive:true,force:true});
  }
});
test('no-extension Phase 2 output matches the actual committed Phase 1 baseline byte for byte',async()=>{
  const directory=await mkdtemp(join(tmpdir(),'svg-baseline-'));
  const git=(args:string[])=>{
    const result=spawnSync('git',['-c','safe.directory='+project,...args],{cwd:project,encoding:'utf8'});
    assert.equal(result.status,0,result.stderr);return result.stdout;
  };
  const baseline='1ba8f9243564bd01e01fda31926e74530febee3a';
  try {
    const checkout=join(directory,'baseline'),working=join(directory,'working');
    await mkdir(checkout);await mkdir(working);
    const paths=git(['ls-tree','-r','--name-only',baseline]).trim().split('\n').filter(path=>path.startsWith('src/') || path==='package.json');
    for(const path of paths) {
      await mkdir(join(checkout,basename(path)==='package.json'?'':path.slice(0,path.lastIndexOf('/'))),{recursive:true});
      await writeFile(join(checkout,path),git(['show',baseline+':'+path]));
    }
    await symlink(join(project,'node_modules'),join(checkout,'node_modules'),'junction');
    const fixtures = join(project, 'doc/transcript');
    await writeFile(join(working,'other.svg'),await readFile(join(fixtures,'other.svg')));
    for (const [session, output, prefix] of [
      ['examples/round2.commands', 'replay.svg', 'help\n'],
      ['doc/transcript/cli-1.txt', 'demo.svg', 'help\n'],
      ['doc/transcript/cli-review.txt', 'replay.svg', ''],
    ] as const) {
      const input = prefix + await readFile(join(project,session),'utf8');
      const before = run(join(checkout,'src/main.ts'),working,input);
      const svg = await readFile(join(working,output));
      await rm(join(working,output));
      const after = run(join(project,'src/main.ts'),working,input,['--config',join(project,'plugins.disabled.json')]);
      assert.deepEqual(after,before);
      assert.deepEqual(await readFile(join(working,output)),svg);
      await rm(join(working,output));
    }
    // Check actual Phase 1 diagnostics and the document left after every failed read.
    const inputs = [
      '<g id="g">DROPPED<rect id="r"/></g>',
      '<g id="g"><rect id="r"/>tail</g>',
      '<g id="g"><g id="nested">bad</g></g>',
      '<g id="g"><![CDATA[not whitespace]]></g>',
      '<text id="t"><tspan>nested</tspan></text>',
      '<rect id="r"><unsupported/></rect>',
      '<g id="g" data-kind="g"/>',
      '<rect id="r" data-kind="rect" width="1"/>',
      '<circle id="c" data-kind="text"/>',
      '<g id="g" data-kind="rect"/>',
      '<g id="g">  \n <!-- ok --> <text id="t"> keep me </text> \t </g>',
    ];
    const commands = ['init', 'create g old', 'save before.svg'];
    for (const [i,body] of inputs.entries()) {
      await writeFile(join(working, 'edge-' + i + '.svg'), '<svg>' + body + '</svg>');
      commands.push('read edge-' + i + '.svg', 'tree');
    }
    const session = commands.join('\n') + '\n';
    const reference = run(join(checkout,'src/main.ts'), working, session);
    const current = run(join(project,'src/main.ts'), working, session, ['--config',join(project,'plugins.disabled.json')]);
    assert.deepEqual(current, reference);
  } finally {
    assert.ok(resolve(directory).startsWith(resolve(tmpdir())+sep) && basename(directory).startsWith('svg-baseline-'));
    await rm(directory,{recursive:true,force:true});
  }
});
