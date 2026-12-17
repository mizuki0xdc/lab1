import type { Shape } from '../domain/shapes/Shape.js';
import type { SvgDocument } from '../domain/SvgDocument.js';
export interface EditorEvent {
  readonly kind: 'init' | 'read' | 'save' | 'edit' | 'undo' | 'redo' | 'canvas';
  readonly document: SvgDocument;
  readonly savedDocument?: SvgDocument;
}
/**
 * All rows in a single render share this decorator's view. Other decorators and later
 * renders get separate snapshots. Treat the documents and row shapes as read-only:
 * writes are not blocked at runtime and can affect this decorator's subsequent rows.
 */
export interface TreeContext {
  readonly document: SvgDocument;
  readonly savedDocument?: SvgDocument;
}
export interface TreeDecorator {
  decorate(shape: Shape | undefined, context: TreeContext): string;
  onEvent?(event: EditorEvent): void;
}
