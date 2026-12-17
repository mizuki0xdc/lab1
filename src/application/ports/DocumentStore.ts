import type { SvgDocument } from '../../domain/SvgDocument.js';

export interface DocumentStore {
  /** Optional storage-specific alias check. Opaque identifiers otherwise match exactly. */
  sameDestination?(left: string, right: string): boolean | Promise<boolean>;
  read(path: string): Promise<{ document: SvgDocument; warnings: string[] }>;
  write(path: string, document: SvgDocument): Promise<void>;
}
