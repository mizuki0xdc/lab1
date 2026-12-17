import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { checkCurrent, compare, temporaryDirectory } from './replay.mjs';

// Use immutable revisions: remote branch names may change when the work is integrated.
export const demos = [
  { folder: 'command-dir', code: '46191ba', config: '7c542a5', session: 'dir',
    commands: 'dir\nhelp\ninit\ncreate rect r 1 2 3 4\nundo\ndir\nredo\nshow r\n' },
  { folder: 'command-stats', code: '7c7a27e', config: 'a70e701', session: 'stats',
    commands: 'dir\nhelp\ninit\nstats\ncreate rect r 1 2 3 4\nstats\nundo\nstats\nredo\n' },
  { folder: 'shape-box', code: 'a32bd85', config: '66e1297', session: 'box' },
  { folder: 'tree-modified-star', code: '4c1aef4', config: '61b62ba', session: 'dirty' },
];
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trimEnd();

function inspect(ref, folder, entry) {
  const commit = git('rev-parse', ref + '^{commit}');
  const base = git('rev-parse', commit + '^');
  const plugin = 'plugins/' + folder;
  const tracked = git('ls-tree', '-r', '--name-only', base).split('\n');
  const existing = [...new Set(tracked.filter(p => p.startsWith('plugins/')).map(p => p.split('/')[1]))];
  const protectedPaths = ['src/application', 'src/domain', 'src/extensions', 'src/host',
    'src/infrastructure', 'src/cli', ...existing.map(p => 'plugins/' + p)];
  for (const path of protectedPaths) {
    assert.ok(tracked.some(p => p.startsWith(path + '/')), 'missing directory at base: ' + path);
  }
  assert.ok(!existing.includes(folder), 'plugin already present: ' + folder);
  const changes = git('diff', '--no-renames', '--name-status', base, commit).split('\n');
  assert.ok(changes.includes('M\t' + entry), 'missing assembly edit: ' + entry);
  assert.ok(changes.includes('A\t' + plugin + '/package.json'), 'missing manifest');
  for (const line of changes) {
    const [status, path] = line.split('\t');
    if (/^(test|docs?)\//.test(path) || path === entry) continue;
    assert.ok(status === 'A' && path.startsWith(plugin + '/'), 'unexpected edit: ' + line);
  }
  assert.equal(git('diff', base, commit, '--', ...protectedPaths, ':(exclude)' + plugin), '');
  return { base, commit, entry, existing, changes, pluginTree: git('rev-parse', commit + ':' + plugin) };
}

function exportSources(commit, directory) {
  mkdirSync(directory);
  const archive = execFileSync('git', ['archive', '--format=tar', commit, '--',
    'package.json', 'plugins.config.json', 'src', 'plugins']);
  execFileSync('tar', ['-xf', '-', '-C', directory], { input: archive });
  return directory;
}

export function inspectDemo({ folder, code, config }) {
  const codeChange = inspect(code, folder, 'src/main.ts');
  const configChange = inspect(config, folder, 'plugins.config.json');
  // The stats pair starts from the two dir assemblies. Only wiring may differ in runtime code.
  assert.equal(git('diff', codeChange.base, configChange.base, '--',
    'src', 'plugins', ':(exclude)src/main.ts'), '', 'different starting implementations');
  assert.equal(codeChange.pluginTree, configChange.pluginTree, 'package differs across demos');
  return { folder, codeChange, configChange };
}

export function verifyDemo(demo) {
  const { folder, code, config, session, commands } = demo;
  const { codeChange, configChange } = inspectDemo(demo);
  const result = temporaryDirectory(root => {
    const a = exportSources(codeChange.commit, join(root, 'code'));
    const b = exportSources(configChange.commit, join(root, 'config'));
    return compare(a, b, session, { commands, expected: session === 'dirty' });
  });
  console.log('OK new plugin, protected files, identical package and session:', folder, code, config);
  return { folder, codeChange, configChange, commands, result };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const path = 'docs/evidence/member-b/verification.json';
  const result = { current: checkCurrent(), demos: demos.map(verifyDemo) };
  const json = JSON.stringify(result, null, 2) + '\n';
  if (process.argv.includes('--record')) writeFileSync(path, json);
  else {
    assert.deepEqual(JSON.parse(json), JSON.parse(readFileSync(path, 'utf8')), 'verification evidence is stale');
    console.log('OK recorded evidence matches the current replay and all four pairs');
  }
}
