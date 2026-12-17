import { EditorError } from '../domain/EditorError.js';
import type { SvgDocument } from '../domain/SvgDocument.js';

export class EditorSession {
  private current: SvgDocument | undefined;
  private defaultSavePath: string | undefined;
  get path(): string | undefined { return this.defaultSavePath; }
  checkpoint() { return { current: this.current, path: this.defaultSavePath }; }
  rollback(snapshot: ReturnType<EditorSession['checkpoint']>): void {
    this.current = snapshot.current;
    this.defaultSavePath = snapshot.path;
  }
  document(): SvgDocument {
    if (!this.current) throw new EditorError("no document. use 'init' or 'read' first");
    return this.current;
  }
  replace(document: SvgDocument, path?: string): void {
    this.current = document;
    this.defaultSavePath = path;
  }
  restore(document: SvgDocument): void { this.current = document; }
  // Pin the read path, or the first successful save path for a new document.
  // Saving another copy must not change where a later parameterless save goes.
  savedTo(path: string): void { this.defaultSavePath ??= path; }
}
