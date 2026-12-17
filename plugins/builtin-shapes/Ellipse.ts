import { GeometricShape } from './GeometricShape.js';

export class Ellipse extends GeometricShape {
  readonly type = 'ellipse';
  protected readonly geometry = ['cx', 'cy', 'rx', 'ry'];
  protected readonly xCoordinates = ['cx'];
  protected readonly yCoordinates = ['cy'];
  protected override readonly nonnegative = ['rx', 'ry'];
  override clone(): Ellipse { const copy = new Ellipse(this.id); this.copyTo(copy); return copy; }
}
