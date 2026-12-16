import type { ChemblTargetProfile } from './bioactivity';
import type { Vec3 } from './molecular';

export type RenderRepresentation =
  | 'cartoon'
  | 'ball_and_stick'
  | 'spacefill'
  | 'backbone_trace'
  | 'pocket_focus';

export type ColorScheme =
  | 'plddt'
  | 'secondary_structure'
  | 'chain'
  | 'hydrophobicity'
  | 'element'
  | 'bfactor'
  | 'pocket_spotlight'
  | 'rmsd_deviation';

export type SurfaceMode = 'none' | 'pocket_hologram' | 'full_electrostatic' | 'full_plddt';

export type QualityPreset = 'ultra' | 'balanced' | 'performance';

export type RightDeckTab = 'structure' | 'chembl' | 'copilot';

export interface TourChapter {
  id: string;
  title: string;
  badge: string;
  narrative: string;
  scientificInsight: string;
  targetStructure?: 'pdb' | 'alphafold' | 'superpose';
  representation?: RenderRepresentation;
  colorScheme?: ColorScheme;
  surfaceMode?: SurfaceMode;
  focusResidueRange?: [number, number];
  focusLigand?: boolean;
  thermalDisorder?: boolean;
  cameraDistanceFactor?: number;
}

export type MissionCategory =
  | 'Oncology'
  | 'Kinase Design'
  | 'Metabolic & GLP-1'
  | 'Neuro & GPCRs'
  | 'Cardio & Rare'
  | 'Antivirals & Epigenetics'
  | 'Structural Icons';

export interface OdysseyMission {
  id: string;
  title: string;
  subtitle: string;
  tagline: string;
  category: MissionCategory;
  accentColor: string;
  geneSymbol: string;
  proteinName: string;
  uniprotId: string;
  pdbId: string;
  ligandCode: string;
  ligandName: string;
  ligandChemblId: string;
  chemblTargetId: string;
  defaultMode: 'pdb' | 'alphafold';
  keyResidues: Array<{
    resSeq: number;
    label: string;
    role: string;
  }>;
  clinicalVariants?: ClinicalVariantSite[];
  chapters: TourChapter[];
  curatedChemblProfile: ChemblTargetProfile;
}

export interface DistanceMeasurement {
  id: string;
  labelA: string;
  labelB: string;
  posA: Vec3;
  posB: Vec3;
  distance: number; // Angstroms
}

export interface Anchor3DLabelSpec {
  id: string;
  text: string;
  subtext?: string;
  kind: 'ligand' | 'hotspot' | 'measurement';
  position: Vec3;
  resSeq?: number;
}

export interface Projected3DLabel extends Anchor3DLabelSpec {
  screenX: number;
  screenY: number;
  visible: boolean;
}

export interface HoverInspection {
  residueIndex: number;
  chainId: string;
  resName: string;
  resSeq: number;
  singleLetter: string;
  plddt: number;
  secondaryStructure: string;
  isPocket: boolean;
  atomName?: string;
  element?: string;
  isLigand?: boolean;
  screenX: number;
  screenY: number;
}

export type SceneActionCommand =
  | { type: 'fly_to_residue'; resSeq: number; chainId?: string }
  | { type: 'highlight_range'; startRes: number; endRes: number; label?: string }
  | { type: 'focus_ligand' }
  | { type: 'set_color_scheme'; scheme: ColorScheme }
  | { type: 'set_representation'; representation: RenderRepresentation }
  | { type: 'set_surface_mode'; surface: SurfaceMode }
  | { type: 'toggle_superposition' }
  | { type: 'toggle_thermal_disorder'; enabled?: boolean }
  | { type: 'reset_camera' };

export interface CopilotActionChip {
  label: string;
  command: SceneActionCommand;
}

export interface ClinicalVariantSite {
  resSeq: number;
  mutation: string; // e.g., "G12C", "T315I", "L858R", "R175H"
  clinicalSignificance: 'Pathogenic / Oncogenic' | 'Drug Resistance' | 'Functional Hotspot';
  phenotype: string;
  source: 'ClinVar / Oncology' | 'UniProt Variant';
}

export interface CopilotMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: number;
  source: 'gemini' | 'local_intelligence';
  actions?: CopilotActionChip[];
  isStreaming?: boolean;
  attachedVisionSnapshot?: boolean;
}
