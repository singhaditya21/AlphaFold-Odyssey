import type { StructureModel } from '../../types/molecular';
import { parseMmcifStructure } from './mmcifParser';
import { parsePdbStructure, type ParseStructureMetadata } from './pdbParser';

export function parseStructureText(
  text: string,
  formatHint?: 'pdb' | 'cif',
  meta: ParseStructureMetadata = {},
): StructureModel {
  const trimmed = text.trimStart();
  const isCif =
    formatHint === 'cif' ||
    trimmed.startsWith('data_') ||
    trimmed.includes('_atom_site.Cartn_x');

  if (isCif) {
    return parseMmcifStructure(text, meta);
  }
  return parsePdbStructure(text, meta);
}

export { parsePdbStructure, parseMmcifStructure };
export type { ParseStructureMetadata };
