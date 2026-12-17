import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import assert from 'node:assert/strict';
import { temporaryDirectory } from './replay.mjs';

const original = readFileSync('doc/transcript/cli-box.txt', 'utf8').split(/\r?\n/);
const firstEdit = original.findIndex(s => s.startsWith('set n2 fill '));
assert.ok(firstEdit > 0);
const setup = original.slice(0, firstEdit).concat('save baseline.svg');
const edits = [...original.slice(firstEdit, firstEdit + 2), 'undo', 'undo', 'redo', 'redo'];
const evidence = 'docs/evidence/member-b';
const frames = temporaryDirectory(cwd => edits.map((_, i) => {
  // A save blocks undo. Replay each prefix in a fresh process and export only at the end.
  const input = [...setup, ...edits.slice(0, i + 1), 'tree n2', 'save snapshot.svg', ''].join('\n');
  const run = spawnSync(process.execPath, [resolve('dist/src/main.js')], { cwd, input, encoding: 'utf8' });
  assert.ifError(run.error);
  assert.equal(run.status, 0);
  assert.equal(run.stderr, '');
  const lines = run.stdout.trimEnd().split('\n');
  const svg = readFileSync(join(cwd, 'snapshot.svg'), 'utf8');
  return { command: edits[i], feedback: lines.at(-5), tree: lines.slice(-4, -1).join('\n'), svg };
}));
const initial = temporaryDirectory(cwd => {
  const input = setup.concat('tree n2', '').join('\n');
  const run = spawnSync(process.execPath, [resolve('dist/src/main.js')], { cwd, input, encoding: 'utf8' });
  assert.equal(run.status, 0);
  assert.equal(run.stderr, '');
  return { command: 'save baseline.svg', tree: run.stdout.trimEnd().split('\n').slice(-3).join('\n'),
    svg: readFileSync(join(cwd, 'baseline.svg'), 'utf8') };
});
const [painted, renamed, undoTitle, undoColor, redoColor, redoTitle] = frames;
for (const [left, right] of [[initial, undoColor], [painted, undoTitle], [painted, redoColor], [renamed, redoTitle]]) {
  assert.equal(left.svg, right.svg);
  assert.equal(left.tree, right.tree);
}
assert.equal(undoTitle.svg, readFileSync(join(evidence, 'flowchart-box.svg'), 'utf8'));
assert.match(renamed.svg, /处理数据 v2/);
assert.doesNotMatch(undoTitle.svg, /处理数据 v2/);
assert.doesNotMatch(undoColor.svg, /#f5a623/);
const data = [initial, ...frames].map(({ svg, tree, command, feedback }) => ({
  image: 'data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64'), tree, command, feedback,
}));
const template = readFileSync('scripts/undo-template.html', 'utf8').replaceAll('\r\n', '\n');
const html = template.replace('/*REPLAY*/', () => JSON.stringify(data).replaceAll('<', '\\u003c'));
writeFileSync(join(evidence, 'undo-demo.html'), html);
console.log('Verified two undo and two redo commands, including exact equality with flowchart-box.svg.');
