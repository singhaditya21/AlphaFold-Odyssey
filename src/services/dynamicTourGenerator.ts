import type { UniprotProfile } from '../types/bioactivity';
import type { PaeData, StructureModel } from '../types/molecular';
import type { TourChapter } from '../types/odyssey';

/**
 * Dynamically generates a 4-chapter choreographed 3D Odyssey Guided Story Tour
 * for ANY arbitrary searched UniProt/AlphaFold, RCSB PDB, or uploaded structure
 * so every protein in the 200M+ database gets a full guided 3D walkthrough.
 */
export function generateDynamicTourChapters(params: {
  model: StructureModel;
  paeData: PaeData | null;
  uniprotProfile: UniprotProfile | null;
}): TourChapter[] {
  const { model, paeData, uniprotProfile } = params;
  const primaryLigand =
    model.ligands.find((l) => l.id === model.primaryLigandId) ?? model.ligands[0] ?? null;
  const canSuperpose = Boolean(
    (model.uniprotId || uniprotProfile?.accession) &&
      (model.pdbId || uniprotProfile?.pdbCrossRefs[0]?.pdbId),
  );
  const firstDomain = paeData?.domains[0];

  const chapters: TourChapter[] = [
    {
      id: 'dyn-ch1',
      title: `Global 3D Architecture — ${model.title.slice(0, 46)}`,
      badge: 'Chapter 01 · Fold Topology',
      narrative: `${model.title} comprises ${model.residues.length} polymer residues across ${model.chains.length} chain(s), organized into ${model.secondaryStructureCounts.helix} α-helical, ${model.secondaryStructureCounts.sheet} β-strand, and ${model.secondaryStructureCounts.coil} coil/loop positions.`,
      scientificInsight:
        uniprotProfile?.functionSummary?.slice(0, 165) ||
        `Inspect how α-helices (magenta) and β-sheets (cyan) pack to form the hydrophobic structural core.`,
      representation: 'cartoon',
      colorScheme: 'secondary_structure',
      surfaceMode: 'none',
      cameraDistanceFactor: 1.05,
    },
    {
      id: 'dyn-ch2',
      title: primaryLigand
        ? `Binding Pocket & Ligand ${primaryLigand.compId} Recognition`
        : 'Primary Catalytic / Concave Cleft Topography',
      badge: 'Chapter 02 · Binding Cavity',
      narrative: primaryLigand
        ? `Bound small-molecule/cofactor ${primaryLigand.compId} (${primaryLigand.atomIndices.length} heavy atoms) is cradled by ${model.pocketResidueIndices.length} contact residues (< 5.0 Å), forming ${model.interactions.length} key non-covalent interactions.`
        : `Geometric concavity screening localized a ${model.pocketResidueIndices.length}-residue deep surface pocket candidate suitable for ligand or cofactor recognition.`,
      scientificInsight:
        model.interactions[0]
          ? `Closest interaction: ${model.interactions[0].residueLabel} (${model.interactions[0].proteinAtomName} ↔ ${model.interactions[0].ligandCompId}:${model.interactions[0].ligandAtomName}) at ${model.interactions[0].distance} Å.`
          : 'Holographic Fresnel surface highlights steric & hydrophobic complementarity across the cavity walls.',
      representation: 'pocket_focus',
      colorScheme: 'pocket_spotlight',
      surfaceMode: 'pocket_hologram',
      focusLigand: true,
      cameraDistanceFactor: 0.55,
    },
    {
      id: 'dyn-ch3',
      title:
        model.source === 'alphafold'
          ? 'AlphaFold pLDDT Confidence & Disorder Dynamics'
          : 'Atomic Rigidity, B-Factors & Domain Modules',
      badge: 'Chapter 03 · Structural Order',
      narrative: model.plddtSummary.conclusion,
      scientificInsight: firstDomain
        ? `PAE analysis isolates ${paeData?.domains.length ?? 1} rigid module(s), anchored by ${firstDomain.label} (intra-PAE ${firstDomain.meanIntraPae} Å).`
        : 'Thermal Disorder shader scales subtle backbone motion by local positional uncertainty.',
      representation: 'cartoon',
      colorScheme: 'plddt',
      surfaceMode: 'none',
      focusResidueRange: firstDomain ? [firstDomain.startResidue, firstDomain.endResidue] : undefined,
      thermalDisorder: true,
      cameraDistanceFactor: 1.0,
    },
    canSuperpose
      ? {
          id: 'dyn-ch4',
          title: 'AlphaFold vs. Experimental PDB Superposition',
          badge: 'Chapter 04 · Kabsch SVD Alignment',
          narrative:
            'Smith-Waterman sequence pairing followed by 2-pass Kabsch SVD rigid-body alignment superposes the AlphaFold proteome prediction directly onto the experimental PDB structure.',
          scientificInsight:
            'Sapphire residues mark the <1.2 Å rigid scaffold while amber/crimson regions reveal induced-fit loop shifts.',
          targetStructure: 'superpose',
          representation: 'cartoon',
          colorScheme: 'rmsd_deviation',
          surfaceMode: 'pocket_hologram',
          thermalDisorder: false,
          cameraDistanceFactor: 0.9,
        }
      : {
          id: 'dyn-ch4',
          title: 'Electrostatic & Hydrophobic Surface Envelope',
          badge: 'Chapter 04 · Molecular Surface',
          narrative:
            'Full-structure Gaussian electron-density surface reveals solvent-accessible charge distribution (crimson negative, sapphire positive, pearl neutral) governing macromolecular recognition.',
          scientificInsight:
            'Use the 3D Laser Distance Ruler (M) to measure pocket widths or inter-domain spans in Angstroms.',
          representation: 'cartoon',
          colorScheme: 'hydrophobicity',
          surfaceMode: 'full_electrostatic',
          thermalDisorder: false,
          cameraDistanceFactor: 1.08,
        },
  ];

  return chapters;
}
