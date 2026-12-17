import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const project = fileURLToPath(new URL('../', import.meta.url));
const fixtures = join(project, 'doc/transcript');
const sha = data => createHash('sha256').update(data).digest('hex');
const file = path => readFileSync(join(fixtures, path));
export const sessions = {
  '1': { output: 'demo.svg', fixture: 'other.svg' },
  box: { output: 'flowchart-box.svg' },
  'stats-dir': { directory: true },
  dirty: { output: 'first.svg' },
};

export function temporaryDirectory(callback) {
  // Keep the exported sources under the project so Node can resolve its dependencies.
  const root = mkdtempSync(join(project, '.verify-'));
  try { return callback(root); }
  finally {
    assert.equal(dirname(root), resolve(project));
    assert.ok(basename(root).startsWith('.verify-'));
    rmSync(root, { recursive: true, force: true });
  }
}

function run(root, configured, cwd, input, output, compiled) {
  const args = compiled ? [] : ['--import', import.meta.resolve('tsx')];
  args.push(join(root, compiled ? 'src/main.js' : 'src/main.ts'));
  if (configured) args.push('--config', join(root, 'plugins.config.json'));
  const result = spawnSync(process.execPath, args, { cwd, input, timeout: 20000 });
  assert.ifError(result.error);
  assert.equal(result.status, 0, result.stderr.toString());
  const streams = { stdout: result.stdout, stderr: result.stderr };
  if (output) {
    streams.svg = readFileSync(join(cwd, output));
    unlinkSync(join(cwd, output));
  }
  return streams;
}

export function compare(codeRoot, configRoot, name, { compiled = false, expected = false, commands } = {}) {
  const spec = sessions[name] ?? { directory: true };
  const input = commands ? Buffer.from(commands) : file('cli-' + name + '.txt');
  assert.doesNotMatch(input.toString(), /^\s*svg>/m);
  return temporaryDirectory(cwd => {
    if (spec.directory) {
      mkdirSync(join(cwd, 'folder'));
      writeFileSync(join(cwd, '.hidden'), 'hidden');
      writeFileSync(join(cwd, 'file.txt'), 'text');
    }
    if (spec.fixture) writeFileSync(join(cwd, spec.fixture), file(spec.fixture));
    const a = run(codeRoot, false, cwd, input, spec.output, compiled);
    const b = run(configRoot, true, cwd, input, spec.output, compiled);
    const hashes = {};
    for (const [stream, buffer] of Object.entries(a)) {
      assert.ok(buffer.equals(b[stream]), name + ': ' + stream + ' differs across assemblies');
      if (expected && stream !== 'svg') {
        const path = 'expected/cli-' + name + '.' + stream + '.txt';
        assert.ok(buffer.equals(file(path)), name + ': ' + stream + ' differs from ' + path);
      }
      hashes[stream] = sha(buffer);
    }
    if (name === 'box') {
      const sample = readFileSync(join(project, 'docs/evidence/member-b/flowchart-box.svg'));
      assert.ok(a.svg.equals(sample), 'flowchart SVG differs from the reviewed fixture');
    }
    if (spec.directory) assert.match(a.stdout.toString(), /\[DIR\]  folder\n\[FILE\]  \.hidden\n\[FILE\]  file.txt/);
    if (commands) {
      assert.equal(a.stderr.length, 0);
      if (name === 'stats') assert.match(a.stdout.toString(), /rect: 1  \(total 1, containers 0\)/);
    }
    return { session: name, inputSha256: sha(input), identical: true, sha256: hashes };
  });
}

export function checkCurrent() {
  const reports = [];
  for (const name of Object.keys(sessions)) {
    const source = compare(project, project, name, { expected: true });
    const built = compare(join(project, 'dist'), join(project, 'dist'), name, { compiled: true, expected: true });
    assert.deepEqual(built, source, name + ': compiled and source CLI differ');
    reports.push(source);
    console.log('OK source + build, both assemblies and expected output:', name);
  }
  return reports;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) checkCurrent();
