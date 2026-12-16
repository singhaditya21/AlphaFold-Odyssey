import { describe, expect, it } from 'vitest';
import { MISSION_CATEGORIES, ODYSSEY_MISSIONS } from '../src/data/missions';
import { summarizeConfidence } from '../src/engine/parsers/modelAssembler';
import { normalizeToNanomolar, pchemblFromNanomolar } from '../src/services/chemblClient';
import { generateDynamicTourChapters } from '../src/services/dynamicTourGenerator';
import { detectRigidDomainsFromPae, parseAlphaFoldPaeJson } from '../src/services/paeAnalyzer';
import { buildScientificMarkdownReport, serializeStructureToPdb } from '../src/services/structureExporter';
import { buildProceduralFallbackPdb } from '../src/data/fallbackStructures';
import { parsePdbStructure } from '../src/engine/parsers';
import type { ResidueRecord } from '../src/types/molecular';

describe('AlphaFold PAE Domain Detection, pLDDT Disorder & ChEMBL Bioactivity', () => {
  it('detects two independent rigid domains separated by a high-error disordered linker in PAE matrix', () => {
    const n = 130;
    const matrix: number[][] = Array.from({ length: n }, (_, i) =>
      Array.from({ length: n }, (__, j) => {
        if (i === j) return 0.5;
        const inDom1 = i < 50 && j < 50;
        const inDom2 = i >= 75 && j >= 75;
        if (inDom1 || inDom2) return 2.4;
        return 26.5; // High inter-domain & linker positional error
      }),
    );

    const domains = detectRigidDomainsFromPae(matrix);
    expect(domains.length).toBe(2);
    expect(domains[0].startResidue).toBe(1);
    expect(domains[0].endResidue).toBe(50);
    expect(domains[1].startResidue).toBe(76);
    expect(domains[1].endResidue).toBe(130);

    const parsed = parseAlphaFoldPaeJson([{ predicted_aligned_error: matrix }], 'P04637');
    expect(parsed).not.toBeNull();
    expect(parsed!.domains.length).toBe(2);
  });

  it('triggers intrinsic disorder warning when >30% of AlphaFold residues have pLDDT < 50', () => {
    const makeRes = (idx: number, plddt: number): ResidueRecord => ({
      index: idx,
      chainId: 'A',
      resSeq: idx + 1,
      resName: 'ALA',
      singleLetter: 'A',
      secondaryStructure: 'coil',
      plddt,
      hydrophobicity: 1.8,
      caAtomIndex: 0,
      oAtomIndex: -1,
      atomIndices: [0],
      center: { x: 0, y: 0, z: 0 },
      isPocket: false,
      pocketDistance: Infinity,
    });

    const mixedDisordered: ResidueRecord[] = [
      ...Array.from({ length: 71 }, (_, i) => makeRes(i, 93)),
      ...Array.from({ length: 29 }, (_, i) => makeRes(i + 71, 38)),
    ];

    const summary = summarizeConfidence(mixedDisordered, 'alphafold');
    expect(summary.isDisorderedWarning).toBe(true);
    expect(summary.veryHighFraction).toBeCloseTo(0.71, 2);
    expect(summary.veryLowFraction).toBeCloseTo(0.29, 2);
  });

  it('exports valid round-trippable PDB coordinates and structured Markdown scientific reports', () => {
    const pdb = buildProceduralFallbackPdb({ ligandCode: 'MOV', residueCount: 40, withLigand: true });
    const model = parsePdbStructure(pdb, { id: '6OIM', title: 'KRAS Export Test', source: 'pdb' });

    const exportedPdb = serializeStructureToPdb(model, 'Kabsch SVD Aligned');
    expect(exportedPdb).toContain('REMARK   1 Kabsch SVD Aligned');
    const reparsed = parsePdbStructure(exportedPdb, { source: 'pdb' });
    expect(reparsed.residues.length).toBe(40);
    expect(reparsed.ligands[0].compId).toBe('MOV');

    const md = buildScientificMarkdownReport({
      model,
      paeData: null,
      chemblProfile: ODYSSEY_MISSIONS[0].curatedChemblProfile,
      superposition: null,
    });
    expect(md).toContain('# AlphaFold Odyssey — Structural & Drug-Discovery Brief');
    expect(md).toContain('SOTORASIB');
  });

  it('normalizes ChEMBL IC50/Ki units consistently to nanomolar and computes pChEMBL', () => {
    expect(normalizeToNanomolar(12.5, 'nM')).toBeCloseTo(12.5, 3);
    expect(normalizeToNanomolar('0.025', 'uM')).toBeCloseTo(25.0, 3);
    expect(normalizeToNanomolar(1.5, 'µM')).toBeCloseTo(1500.0, 3);
    expect(normalizeToNanomolar(400, 'pM')).toBeCloseTo(0.4, 3);
    expect(pchemblFromNanomolar(1.0)).toBeCloseTo(9.0, 2);
    expect(pchemblFromNanomolar(10.0)).toBeCloseTo(8.0, 2);
  });

  it('validates all 28 curated flagship Odyssey Missions across 7 categories and dynamic tour generation', () => {
    expect(ODYSSEY_MISSIONS.length).toBe(28);
    expect(MISSION_CATEGORIES.length).toBe(8); // ALL + 7 domain categories

    const ids = new Set<string>();
    const coveredCategories = new Set<string>();
    for (const m of ODYSSEY_MISSIONS) {
      expect(ids.has(m.id)).toBe(false);
      ids.add(m.id);
      coveredCategories.add(m.category);

      expect(m.pdbId).toMatch(/^[0-9][A-Z0-9]{3}$/);
      expect(m.uniprotId.length).toBeGreaterThanOrEqual(6);
      expect(m.chemblTargetId).toMatch(/^CHEMBL[0-9]+$/);
      expect(m.chapters.length).toBe(4);
      expect(m.keyResidues.length).toBeGreaterThanOrEqual(3);
      expect(m.curatedChemblProfile.drugsAndMechanisms.length).toBeGreaterThanOrEqual(1);
      expect(m.curatedChemblProfile.topBioactivities.length).toBeGreaterThanOrEqual(3);
    }
    expect(coveredCategories.size).toBe(7);

    // Dynamic 4-chapter tour generation for arbitrary searched/uploaded proteins
    const pdb = buildProceduralFallbackPdb({ ligandCode: 'MOV', residueCount: 42, withLigand: true });
    const customModel = parsePdbStructure(pdb, { title: 'Custom Searched Target', source: 'pdb' });
    const dynChapters = generateDynamicTourChapters({
      model: customModel,
      paeData: null,
      uniprotProfile: null,
    });
    expect(dynChapters.length).toBe(4);
    expect(dynChapters[1].focusLigand).toBe(true);
  });
});
