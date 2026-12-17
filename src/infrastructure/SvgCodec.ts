import { XMLParser, XMLValidator } from 'fast-xml-parser';
import { EditorError } from '../domain/EditorError.js';
import { SvgDocument } from '../domain/SvgDocument.js';
import type { Shape } from '../domain/shapes/Shape.js';
import { ShapeFactory } from '../application/ShapeFactory.js';

type XmlNode = Record<string, unknown>;

/** Restricted SVG codec: rejects unsupported semantics instead of dropping them. */
export class SvgCodec {
  constructor(private readonly factory: ShapeFactory) {}

  decode(source: string): { document: SvgDocument; warnings: string[] } {
    if (/<!DOCTYPE/i.test(source)) throw new EditorError('SVG doctype is not supported');
    const validation = XMLValidator.validate(source);
    if (validation !== true) throw new EditorError(`invalid SVG: ${validation.err.msg}`);
    const parser = new XMLParser({
      preserveOrder: true, ignoreAttributes: false, attributeNamePrefix: '',
      parseTagValue: false, parseAttributeValue: false, trimValues: false,
    });
    const parsed = parser.parse(source) as XmlNode[];
    const roots = parsed.filter(node => this.tag(node) !== undefined);
    const root = roots[0];
    if (roots.length !== 1 || !root || this.tag(root) !== 'svg') throw new EditorError('expected one svg root');
    const attrs = this.attributes(root);
    const width = EditorError.number(attrs.width ?? '800', 'width');
    const height = EditorError.number(attrs.height ?? '600', 'height');
    for (const key of Object.keys(attrs)) {
      if (!['xmlns', 'width', 'height', 'viewBox'].includes(key)) throw new EditorError(`unsupported svg attribute: ${key}`);
    }
    if (attrs.xmlns !== undefined && attrs.xmlns !== 'http://www.w3.org/2000/svg') throw new EditorError('invalid SVG namespace');
    if (attrs.viewBox !== undefined) {
      const box = attrs.viewBox.trim().split(/[\s,]+/).map(Number);
      if (box.length !== 4 || box[0] !== 0 || box[1] !== 0 || box[2] !== width || box[3] !== height) {
        throw new EditorError('only viewBox="0 0 width height" is supported');
      }
    }
    const document = new SvgDocument(width, height);
    const nodes = root.svg as XmlNode[];
    const used = new Set<string>(['__document_root__']);
    this.reserveIds(nodes, used);
    const warnings: string[] = [];
    const counters = new Map<string, number>();
    const build = (entries: XmlNode[]): Shape[] => {
      const result: Shape[] = [];
      for (const node of entries) {
        const tag = this.tag(node);
        if (!tag) {
          if (String(node['#text'] ?? '').trim()) throw new EditorError('unexpected text outside text element');
          continue;
        }
        const attributes = this.attributes(node);
        let id = attributes.id;
        if (!id) {
          let next = counters.get(tag) ?? 0;
          do { id = tag + ++next; } while (used.has(id));
          counters.set(tag, next); used.add(id);
          warnings.push('warning: assigned id ' + id + ' to unnamed <' + tag + '>');
        }
        const entries = node[tag] as XmlNode[];
        const elements = entries.filter(entry => this.tag(entry));
        const text = entries.map(entry => String(entry['#text'] ?? '')).join('');
        result.push(this.factory.read({id, tag, attributes, text}, elements.length ? () => build(elements) : []));
      }
      return result;
    };
    build(nodes).forEach(shape => document.add(shape));
    return { document, warnings };
  }

  encode(document: SvgDocument): string {
    const body = document.children.map(shape => this.element(shape, '  ')).join('\n');
    return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${document.width}" height="${document.height}" viewBox="0 0 ${document.width} ${document.height}">\n${body}\n</svg>\n`;
  }
  private element(shape: Shape, indent: string): string {
    const attrs = Object.entries({ id: shape.id, ...shape.getSerializationAttributes() })
      .map(([key, value]) => `${key}="${this.escape(value)}"`).join(' ');
    if (shape.textContent !== undefined) return `${indent}<${shape.type} ${attrs}>${this.escape(shape.textContent)}</${shape.type}>`;
    if (!shape.children.length) return `${indent}<${shape.type} ${attrs}/>`;
    return `${indent}<${shape.type} ${attrs}>\n${shape.children.map(child => this.element(child, indent + '  ')).join('\n')}\n${indent}</${shape.type}>`;
  }
  private escape(value: string): string {
    return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&apos;');
  }
  private tag(node: XmlNode): string | undefined {
    return Object.keys(node).find(key => key !== ':@' && !key.startsWith('#') && !key.startsWith('?'));
  }
  private attributes(node: XmlNode): Record<string, string> { return (node[':@'] ?? {}) as Record<string, string>; }
  private reserveIds(nodes: XmlNode[], used: Set<string>): void {
    for (const node of nodes) {
      const tag = this.tag(node);
      if (!tag) continue;
      const id = this.attributes(node).id;
      if (id) {
        if (used.has(id)) throw new EditorError(`id already exists: ${id}`);
        used.add(id);
      }
      this.reserveIds(node[tag] as XmlNode[], used);
    }
  }
}
