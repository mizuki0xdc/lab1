import assert from 'node:assert/strict';
import { test } from 'node:test';
import { spawnSync } from 'node:child_process';
import { mkdtemp, readFile, rmdir, unlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

test('actual CLI replays the acceptance script and matches both output streams', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'svg-cli-'));
  try {
    const fixture = (name: string) => readFile(new URL(`../examples/round2.${name}`, import.meta.url), 'utf8');
    const result = spawnSync(process.execPath, [
      '--import', import.meta.resolve('tsx'), fileURLToPath(new URL('../src/main.ts', import.meta.url)),
      '--config', fileURLToPath(new URL('../plugins.disabled.json', import.meta.url)),
    ], { cwd: directory, input: await fixture('commands'), encoding: 'utf8', timeout: 15000 });
    assert.ifError(result.error);
    assert.equal(result.status, 0);
    assert.equal(result.stdout.replaceAll('\r\n', '\n'), (await fixture('stdout.txt')).replaceAll('\r\n', '\n'));
    assert.equal(result.stderr.replaceAll('\r\n', '\n'), (await fixture('stderr.txt')).replaceAll('\r\n', '\n'));
    assert.match(await readFile(join(directory, 'replay.svg'), 'utf8'), /id="c1" cx="130"/);
  } finally {
    await unlink(join(directory, 'replay.svg')).catch(() => undefined);
    await rmdir(directory);
  }
});
