import { EditorError, Shape } from '../../src/public.js';

export abstract class GeometricShape extends Shape {
  protected abstract readonly geometry: readonly string[];
  protected abstract readonly xCoordinates: readonly string[];
  protected abstract readonly yCoordinates: readonly string[];
  protected readonly nonnegative: readonly string[] = [];
  protected readonly paint: string | undefined = 'fill';
  protected readonly compactNames: Readonly<Record<string, string>> = {};

  override geometrySummary(compact = false): string {
    return this.geometry.map(key => `${compact ? this.compactNames[key] ?? key : key}=${this.value(key)}`).join(' ');
  }

  override movementSummary(_dx: number, _dy: number, backward = false): string {
    const points = this.xCoordinates.map((key, index) => `(${this.value(key)},${this.value(this.yCoordinates[index]!)})`);
    return `${this.type}#${this.id} moved ${backward ? 'back ' : ''}to ${points.join(' -> ')}`;
  }

  override initialize(args: readonly string[]): void {
    const count = this.geometry.length;
    if (args.length !== count && !(this.paint && args.length === count + 1)) {
      throw new EditorError(`invalid parameters for ${this.type}`);
    }
    this.geometry.forEach((key, index) => this.set(key, args[index]!));
    if (args[count] !== undefined && this.paint) this.set(this.paint, args[count]!);
  }

  override set(name: string, value: string): void {
    if (!this.geometry.includes(name)) return super.set(name, value);
    const number = EditorError.number(value, name);
    if (this.nonnegative.includes(name) && number < 0) throw new EditorError(`${name} must not be negative`);
    this.attributes.set(name, String(number));
  }

  override move(dx: number, dy: number): void {
    for (const key of this.xCoordinates) this.set(key, String(this.value(key) + dx));
    for (const key of this.yCoordinates) this.set(key, String(this.value(key) + dy));
  }

  override scale(factor: number): void {
    if (!Number.isFinite(factor) || factor <= 0) throw new EditorError('scale factor must be positive');
    for (const key of this.geometry) this.set(key, String(this.value(key) * factor));
  }

  protected value(key: string): number { return Number(this.attributes.get(key) ?? 0); }
}
