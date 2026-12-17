import {execFileSync} from 'node:child_process';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import ts from 'typescript';
const roles = JSON.parse(await readFile(new URL('./metric-roles.json', import.meta.url), 'utf8'));
const args=process.argv.slice(2);
function option(name,fallback) {const index=args.indexOf(name);return index<0?fallback:args[index+1];}
const from=option('--from','final'),to=option('--to','HEAD'),output=option('--output','docs/metrics');
const git=(...args)=>execFileSync('git',['-c','safe.directory='+process.cwd(),...args],{encoding:'utf8'});
function complexity(source,path) {
  const ast=ts.createSourceFile(path,source,ts.ScriptTarget.Latest,true);
  let count=0;
  function walk(node) {
    if(ts.isFunctionLike(node) && node.body) {
      let value=1;
      function decisions(child) {
        if(ts.isFunctionLike(child) && child!==node) {walk(child);return;}
        if(ts.isIfStatement(child)||ts.isConditionalExpression(child)||ts.isForStatement(child)||ts.isForInStatement(child)||ts.isForOfStatement(child)||ts.isWhileStatement(child)||ts.isDoStatement(child)||ts.isCatchClause(child)||ts.isCaseClause(child)) value++;
        if(ts.isBinaryExpression(child)&&[ts.SyntaxKind.AmpersandAmpersandToken,ts.SyntaxKind.BarBarToken,ts.SyntaxKind.QuestionQuestionToken].includes(child.operatorToken.kind)) value++;
        ts.forEachChild(child,decisions);
      }
      ts.forEachChild(node.body,decisions);count+=value;
    } else ts.forEachChild(node,walk);
  }
  walk(ast);return count;
}
function category(path) {
  if(path.startsWith('plugins/') || path.startsWith('src/application/commands/') || /src\/domain\/shapes\/(Rect|Circle|Ellipse|Line|Text)\.ts$/.test(path)) return 'plugin';
  if(path.startsWith('src/host/')||path.startsWith('src/infrastructure/')||path.startsWith('src/cli/')||path==='src/main.ts') return 'assembly';
  return 'kernel';
}
function collect(ref) {
  const revision=git('rev-parse',ref).trim();
  const files=git('ls-tree','-r','--name-only',ref).trim().split('\n')
    .filter(path=>/^(src|plugins)\//.test(path)&&/\.(ts|js|mjs)$/.test(path)&&!path.endsWith('.d.ts')&&!/\.test\.[cm]?[jt]s$/.test(path));
  const rows=files.map(path=>{
    const text=git('show',revision+':'+path);
    const responsibility=roles[path];
    if (!responsibility) throw new Error('missing responsibility in scripts/metric-roles.json for ' + path);
    return {path,category:category(path),responsibility,lines:text.trimEnd()?text.trimEnd().split('\n').length:0,complexity:complexity(text,path)};
  });
  const totals=Object.fromEntries(['kernel','assembly','plugin'].map(group=>[group,{lines:rows.filter(row=>row.category===group).reduce((n,row)=>n+row.lines,0),complexity:rows.filter(row=>row.category===group).reduce((n,row)=>n+row.complexity,0)}]));
  return {ref,revision,files:rows,totals};
}
try {
  const before=collect(from),after=collect(to);
  const result={scope:'CLI tracked runtime source; excludes dependencies, builds, tests, docs, metrics scripts and VSCode extensions',method:'Physical lines; AST cyclomatic sum per implemented function: 1 + if/conditional/loops/catch/case/&&/||/??. Nested functions counted separately. Baseline concrete leaves and command implementations classify as plugin for before/after comparability; structural Group remains kernel.',before,after,delta:Object.fromEntries(['kernel','assembly','plugin'].map(group=>[group,{lines:after.totals[group].lines-before.totals[group].lines,complexity:after.totals[group].complexity-before.totals[group].complexity}]))};
  await mkdir(output,{recursive:true});
  await writeFile(output+'/metrics.json',JSON.stringify(result,null,2)+'\n');
  await writeFile(output+'/files.md','# CLI file inventory (script generated)\n\nBaseline: '+before.revision+'\n\nTarget: '+after.revision+'\n\n'+
    '| File | Category | Responsibility | Lines | Cyclomatic |\n|---|---|---|---:|---:|\n'+after.files.map(row=>`| ${row.path} | ${row.category} | ${row.responsibility} | ${row.lines} | ${row.complexity} |`).join('\n')+'\n\n'+result.method+'\n');
  process.stdout.write(JSON.stringify(result.delta,null,2)+'\n');
} catch(error) {process.stderr.write('error: cannot generate historical metrics; check both Git refs (final/p2 are not created by this script): '+error.message+'\n');process.exitCode=1;}
