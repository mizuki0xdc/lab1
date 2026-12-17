import type { SvgDocument } from '../domain/SvgDocument.js';
import type { Shape } from '../domain/shapes/Shape.js';
import { ExtensionRegistry } from '../extensions/ExtensionRegistry.js';
type Decorate = (id: string | undefined) => string;

export class TreeFormatter {
  constructor(private readonly registry = new ExtensionRegistry()) {}
  tree(document: SvgDocument, id?: string, savedDocument?: SvgDocument): string {
    const decorate = this.registry.prepareTree({ document, savedDocument });
    if (id !== undefined) {
      const shape = document.find(id);
      return [shape.describe() + decorate(shape.id), ...this.children(shape.children, '', decorate)].join('\n');
    }
    return [`svg (${document.width}x${document.height})` + decorate(undefined), ...this.children(document.children, '', decorate)].join('\n');
  }
  show(document: SvgDocument, id: string): string {
    const shape = document.find(id);
    const parent = shape.parent;
    const parentLabel = parent?.parent ? `${parent.type}#${parent.id}` : 'svg';
    return [
      `${shape.type}#${shape.id}  parent=${parentLabel}`,
      ...[shape.geometrySummary(), shape.styleSummary(),
        shape.textContent === undefined ? '' : `text=${JSON.stringify(shape.textContent)}`]
        .filter(Boolean).map(line => `  ${line}`),
    ].join('\n');
  }
  private children(shapes: readonly Shape[], prefix: string, decorate: Decorate): string[] {
    return shapes.flatMap((shape, index) => {
      const last = index === shapes.length - 1;
      return [
        `${prefix}${last ? '└── ' : '├── '}${shape.describe()}${decorate(shape.id)}`,
        ...this.children(shape.children, prefix + (last ? '    ' : '│   '), decorate),
      ];
    });
  }
}
