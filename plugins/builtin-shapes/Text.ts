import { EditorError } from '../../src/public.js';
import { GeometricShape } from './GeometricShape.js';

export class Text extends GeometricShape {
  readonly type = 'text';
  protected readonly geometry = ['x', 'y'];
  protected readonly xCoordinates = ['x'];
  protected readonly yCoordinates = ['y'];
  private content = '';

  override get textContent(): string { return this.content; }
  override geometrySummary(compact = false): string {
    return compact ? `(${this.value('x')},${this.value('y')})` : super.geometrySummary();
  }
  override initialize(args: readonly string[]): void {
    if (args.length !== 3) throw new EditorError('invalid parameters for text');
    this.set('x', args[0]!);
    this.set('y', args[1]!);
    this.set('text', args[2]!);
  }
  override set(name: string, value: string): void {
    if (name === 'text') this.content = value;
    else super.set(name, value);
  }
  override clone(): Text {
    const copy = new Text(this.id);
    this.copyTo(copy);
    copy.content = this.content;
    return copy;
  }
}
