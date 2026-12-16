export interface LipinskiProperties {
  molecularWeight: number | null;
  alogp: number | null;
  psa: number | null; // Topological polar surface area (Å²)
  hba: number | null; // H-bond acceptors
  hbd: number | null; // H-bond donors
  rotatableBonds: number | null;
  numRo5Violations: number | null;
  qedWeighted: number | null; // Quantitative Estimate of Drug-likeness (0 - 1)
  aromaticRings: number | null;
  fullMolFormula: string | null;
}

export interface ChemblDrugMechanism {
  moleculeChemblId: string;
  moleculeName: string;
  mechanismOfAction: string;
  actionType: string;
  maxPhase: number;
  firstApproval?: number | null;
  smiles?: string | null;
  pdbLigandCode?: string | null;
  imageUrl: string;
  properties: LipinskiProperties;
}

export interface BioactivityPoint {
  activityId: string;
  moleculeChemblId: string;
  moleculeName: string;
  standardType: 'IC50' | 'Ki' | 'Kd' | 'EC50' | string;
  standardRelation: string;
  valueNm: number; // Normalized to nanomolar (nM)
  pchemblValue: number; // -log10(Molar)
  assayDescription: string;
  maxPhase: number;
  smiles?: string | null;
  imageUrl: string;
  properties?: LipinskiProperties;
}

export interface ChemblTargetProfile {
  targetChemblId: string;
  prefName: string;
  targetType: string;
  organism: string;
  uniprotId: string;
  drugsAndMechanisms: ChemblDrugMechanism[];
  topBioactivities: BioactivityPoint[];
  selectedCompoundId: string | null;
  isFallback?: boolean;
}

export interface UniprotFeatureAnnotation {
  type: 'Active site' | 'Binding site' | 'Domain' | 'Mutagenesis' | 'Site' | string;
  description: string;
  start: number;
  end: number;
}

export interface UniprotProfile {
  accession: string;
  entryName: string;
  proteinName: string;
  geneName: string;
  organism: string;
  sequenceLength: number;
  functionSummary: string;
  pdbCrossRefs: Array<{
    pdbId: string;
    method: string;
    resolution: string;
    chains: string;
  }>;
  chemblTargetId: string | null;
  features: UniprotFeatureAnnotation[];
}
