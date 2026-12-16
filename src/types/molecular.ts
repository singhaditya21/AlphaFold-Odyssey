export type SecondaryStructureType = 'helix' | 'sheet' | 'coil';

export type StructureSource = 'alphafold' | 'pdb' | 'upload';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface AtomRecord {
  serial: number;
  name: string;
  element: string;
  resName: string;
  chainId: string;
  resSeq: number;
  iCode: string;
  x: number;
  y: number;
  z: number;
  occupancy: number;
  bFactor: number; // In AlphaFold structures, bFactor holds per-residue pLDDT (0-100)
  isHet: boolean;
  residueIndex: number; // Index into StructureModel.residues (-1 for non-polymer ligands/waters)
}

export interface ResidueRecord {
  index: number;
  chainId: string;
  resSeq: number;
  resName: string;
  singleLetter: string;
  secondaryStructure: SecondaryStructureType;
  plddt: number; // 0-100 confidence (or normalized B-factor metric)
  hydrophobicity: number; // Kyte-Doolittle (-4.5 to +4.5)
  caAtomIndex: number; // Index into StructureModel.atoms (-1 if missing)
  oAtomIndex: number; // Carbonyl oxygen index (-1 if missing)
  atomIndices: number[];
  center: Vec3;
  isPocket: boolean;
  pocketDistance: number; // Minimum heavy-atom distance to primary bound ligand (Infinity if none)
  rmsdDeviation?: number; // Per-residue Cα deviation (Å) populated during Kabsch 3D superposition
}

export interface ChainRecord {
  id: string;
  residueIndices: number[];
  sequence: string;
  meanPlddt: number;
}

export interface LigandBond {
  atomIndexA: number; // Index into StructureModel.atoms
  atomIndexB: number; // Index into StructureModel.atoms
  order: 1 | 2 | 3;
}

export interface LigandRecord {
  id: string; // e.g., "MOV_A_201"
  compId: string; // 3-letter PDB chemical component ID, e.g., "MOV", "STI", "AQ4"
  chainId: string;
  resSeq: number;
  atomIndices: number[];
  bonds: LigandBond[];
  center: Vec3;
  radius: number;
  isCofactorOrIon: boolean;
}

export type NonCovalentInteractionType =
  | 'hydrogen_bond'
  | 'hydrophobic'
  | 'salt_bridge'
  | 'pi_stacking'
  | 'metal_coordination';

export interface NonCovalentInteraction {
  id: string;
  type: NonCovalentInteractionType;
  ligandCompId: string;
  ligandAtomIndex: number;
  ligandAtomName: string;
  proteinAtomIndex: number;
  proteinAtomName: string;
  residueIndex: number;
  residueLabel: string; // e.g. "MET 793 (A)"
  distance: number; // Angstroms
  from: Vec3;
  to: Vec3;
}

export interface PlddtSummary {
  meanPlddt: number;
  veryHighFraction: number; // > 90
  confidentFraction: number; // 70 - 90
  lowFraction: number; // 50 - 70
  veryLowFraction: number; // < 50
  conclusion: string;
  isDisorderedWarning: boolean;
}

export interface RigidDomain {
  id: number;
  startResidue: number; // 1-based residue index
  endResidue: number; // 1-based residue index
  meanPlddt: number;
  meanIntraPae: number;
  label: string;
}

export interface PaeData {
  uniprotId: string;
  size: number;
  matrix: number[][]; // Expected position error in Angstroms (0 - 31.75)
  maxError: number;
  domains: RigidDomain[];
  interDomainSummary: string;
}

export interface SuperpositionResult {
  alignedResidueCount: number;
  rmsd: number; // Angstroms
  perResidueDeviations: Array<{
    targetResSeq: number;
    mobileResSeq: number;
    singleLetter: string;
    distance: number;
  }>;
  rotationMatrix: number[]; // 9-element row-major 3x3
  translation: Vec3;
  mobileCentroid: Vec3;
  targetCentroid: Vec3;
}

export interface StructureModel {
  id: string;
  title: string;
  subtitle: string;
  source: StructureSource;
  uniprotId?: string;
  pdbId?: string;
  geneSymbol?: string;
  organism?: string;
  experimentalMethod?: string;
  resolution?: number | null;
  atoms: AtomRecord[];
  polymerBonds: Array<[number, number]>; // Indices into atoms for ball-and-stick representation
  residues: ResidueRecord[];
  chains: ChainRecord[];
  ligands: LigandRecord[];
  primaryLigandId: string | null;
  interactions: NonCovalentInteraction[];
  pocketResidueIndices: number[];
  center: Vec3;
  boundingRadius: number;
  plddtSummary: PlddtSummary;
  secondaryStructureCounts: {
    helix: number;
    sheet: number;
    coil: number;
  };
}
