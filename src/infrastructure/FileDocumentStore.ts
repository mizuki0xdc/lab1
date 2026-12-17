import { readFile, realpath, writeFile, rename, unlink } from 'node:fs/promises';
import { basename, dirname, relative, resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { EditorError } from '../domain/EditorError.js';
import type { SvgDocument } from '../domain/SvgDocument.js';
import type { DocumentStore } from '../application/ports/DocumentStore.js';
import { SvgCodec } from './SvgCodec.js';

export class FileDocumentStore implements DocumentStore {
  constructor(private readonly codec: SvgCodec) {}
  async sameDestination(left: string, right: string): Promise<boolean> {
    // The atomic rename replaces a directory entry. Follow directory links, never the final link.
    const entry = async (path: string) => resolve(await realpath(dirname(path)), basename(path));
    try {
      const [a, b] = await Promise.all([entry(left), entry(right)]);
      return relative(a, b) === '';
    } catch {
      // Defer missing or inaccessible directory errors to the actual read or write.
      return relative(resolve(left), resolve(right)) === '';
    }
  }
  async read(path: string): Promise<{ document: SvgDocument; warnings: string[] }> {
    let source: string;
    try { source = await readFile(path, 'utf8'); }
    catch { throw new EditorError(`cannot read file: ${path}`); }
    return this.codec.decode(source);
  }
  async write(path: string, document: SvgDocument): Promise<void> {
    const temporaryPath = `${path}.${randomUUID()}.tmp`;
    try {
      await writeFile(temporaryPath, this.codec.encode(document), { encoding: 'utf8', flag: 'wx' });
      await rename(temporaryPath, path);
    } catch {
      await unlink(temporaryPath).catch(() => undefined);
      throw new EditorError(`cannot write file: ${path}`);
    }
  }
}
