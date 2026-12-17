import { GeometricShape } from './GeometricShape.js';

export class Circle extends GeometricShape {
  readonly type = 'circle';
  protected readonly geometry = ['cx', 'cy', 'r'];
  protected readonly xCoordinates = ['cx'];
  protected readonly yCoordinates = ['cy'];
  protected override readonly nonnegative = ['r'];
  override clone(): Circle { const copy = new Circle(this.id); this.copyTo(copy); return copy; }
}
