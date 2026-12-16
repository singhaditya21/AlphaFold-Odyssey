export const THREE_TO_ONE_AA: Record<string, string> = {
  ALA: 'A',
  ARG: 'R',
  ASN: 'N',
  ASP: 'D',
  CYS: 'C',
  GLN: 'Q',
  GLU: 'E',
  GLY: 'G',
  HIS: 'H',
  ILE: 'I',
  LEU: 'L',
  LYS: 'K',
  MET: 'M',
  PHE: 'F',
  PRO: 'P',
  SER: 'S',
  THR: 'T',
  TRP: 'W',
  TYR: 'Y',
  VAL: 'V',
  // Common modified amino acids in crystal structures
  MSE: 'M',
  CSO: 'C',
  CSD: 'C',
  CME: 'C',
  SEP: 'S',
  TPO: 'T',
  PTR: 'Y',
  HYP: 'P',
  MLY: 'K',
  KCX: 'K',
  SEC: 'U',
  PYL: 'O',
  // DNA / RNA nucleotides (e.g. 1TUP p53-DNA complex)
  DA: 'a',
  DC: 'c',
  DG: 'g',
  DT: 't',
  DI: 'i',
  A: 'a',
  C: 'c',
  G: 'g',
  U: 'u',
};

export const NUCLEOTIDE_RESIDUES = new Set(['DA', 'DC', 'DG', 'DT', 'DI', 'A', 'C', 'G', 'U']);

export const KYTE_DOOLITTLE: Record<string, number> = {
  ILE: 4.5,
  VAL: 4.2,
  LEU: 3.8,
  PHE: 2.8,
  CYS: 2.5,
  MET: 1.9,
  ALA: 1.8,
  GLY: -0.4,
  THR: -0.7,
  SER: -0.8,
  TRP: -0.9,
  TYR: -1.3,
  PRO: -1.6,
  HIS: -3.2,
  GLU: -3.5,
  GLN: -3.5,
  ASP: -3.5,
  ASN: -3.5,
  LYS: -3.9,
  ARG: -4.5,
};

export const COVALENT_RADII: Record<string, number> = {
  H: 0.31,
  C: 0.76,
  N: 0.71,
  O: 0.66,
  F: 0.57,
  P: 1.07,
  S: 1.05,
  CL: 1.02,
  BR: 1.2,
  I: 1.39,
  ZN: 1.22,
  MG: 1.41,
  FE: 1.32,
  CA: 1.76,
  MN: 1.39,
};

export const VDW_RADII: Record<string, number> = {
  H: 1.2,
  C: 1.7,
  N: 1.55,
  O: 1.52,
  F: 1.47,
  P: 1.8,
  S: 1.8,
  CL: 1.75,
  BR: 1.85,
  I: 1.98,
  ZN: 1.39,
  MG: 1.73,
  FE: 1.55,
  CA: 1.97,
};

export const SOLVENT_AND_BUFFER_CODES = new Set([
  'HOH',
  'WAT',
  'DOD',
  'H2O',
  'SO4',
  'PO4',
  'GOL',
  'EDO',
  'PEG',
  'PGE',
  'DMS',
  'ACT',
  'ACE',
  'FMT',
  'TRS',
  'MES',
  'HEZ',
  'MPD',
  'IPA',
  'EOH',
  'BME',
  'CIT',
  'TAR',
  'SUC',
  'NA',
  'CL',
  'K',
  'BR',
  'IOD',
]);

export const COFACTOR_OR_METAL_CODES = new Set([
  'ZN',
  'MG',
  'MN',
  'FE',
  'FE2',
  'CA',
  'CU',
  'CO',
  'NI',
  'HEM',
  'HEC',
  'FAD',
  'FMN',
  'NAD',
  'NAP',
  'NDP',
  'SAM',
  'SAH',
]);

export function isPolymerResidue(resName: string): boolean {
  return Object.prototype.hasOwnProperty.call(THREE_TO_ONE_AA, resName.toUpperCase());
}

export function normalizeElementSymbol(rawElement: string, atomName: string): string {
  const cleaned = rawElement.trim().toUpperCase().replace(/[^A-Z]/g, '');
  if (cleaned.length > 0 && cleaned.length <= 2) {
    return cleaned;
  }
  const nameClean = atomName.trim().toUpperCase().replace(/^[0-9]+/, '');
  if (nameClean.startsWith('CL')) return 'CL';
  if (nameClean.startsWith('BR')) return 'BR';
  if (nameClean.startsWith('ZN')) return 'ZN';
  if (nameClean.startsWith('MG')) return 'MG';
  if (nameClean.startsWith('FE')) return 'FE';
  return nameClean.slice(0, 1) || 'C';
}
