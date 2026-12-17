import { GeometricShape } from './GeometricShape.js';

export class Rect extends GeometricShape {
  readonly type = 'rect';
  protected override readonly compactNames = { width: 'w', height: 'h' };
  protected readonly geometry = ['x', 'y', 'width', 'height'];
  protected readonly xCoordinates = ['x'];
  protected readonly yCoordinates = ['y'];
  protected override readonly nonnegative = ['width', 'height'];
  override clone(): Rect { const copy = new Rect(this.id); this.copyTo(copy); return copy; }
}
