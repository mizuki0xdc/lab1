import { SvgDocument } from '../../src/public.js';
import type { EditorEvent, Shape, TreeContext, TreeDecorator } from '../../src/public.js';

/** Compare local state first, then propagate changes from children to parents. */
export class ModifiedStar implements TreeDecorator {
  private baseline?: SvgDocument;
  private modified?: Set<string | undefined>;
  private readonly initialChecks = new WeakMap<TreeContext, Set<string | undefined>>();

  onEvent(event: EditorEvent): void {
    const reset = event.kind === 'init' || event.kind === 'read' || event.kind === 'save';
    const baseline = reset ? event.document : event.savedDocument ?? this.baseline;
    // Event documents are isolated snapshots. Only publish a fully calculated result.
    const modified = reset ? new Set<string | undefined>() : this.changes(event.document, baseline);
    this.baseline = baseline;
    this.modified = modified;
  }

  decorate(shape: Shape | undefined, context: TreeContext): string {
    // A decorator activated after an edit may not have received an event yet.
    let modified = this.modified ?? this.initialChecks.get(context);
    if (!modified) {
      modified = this.changes(context.document, context.savedDocument);
      this.initialChecks.set(context, modified);
    }
    return modified.has(shape?.id) ? '*' : '';
  }

  private fingerprint(shape: Shape): string {
    const attributes = shape.getSerializationAttributes();
    return JSON.stringify([
      shape.type, shape.kind, shape.parent?.id, shape.textContent,
      Object.keys(attributes).sort().map(key => [key, attributes[key]]),
      shape.children.map(child => child.id),
    ]);
  }

  private changes(document: SvgDocument, reference = new SvgDocument(document.width, document.height)) {
    const saved = new Map(reference.all().map(node => [node.id, this.fingerprint(node)]));
    const changed = new Set<string | undefined>();
    // Reverse preorder visits every child before its parent. Each node is compared once.
    for (const node of document.all().reverse()) {
      if (saved.get(node.id) !== this.fingerprint(node) || node.children.some(child => changed.has(child.id))) {
        changed.add(node.id);
      }
    }
    const rootChanged = document.width !== reference.width || document.height !== reference.height
      || JSON.stringify(document.children.map(c => c.id)) !== JSON.stringify(reference.children.map(c => c.id));
    if (rootChanged || changed.size) changed.add(undefined);
    return changed;
  }
}
