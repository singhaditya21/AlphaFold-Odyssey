import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { buildProceduralFallbackPdb } from '../src/data/fallbackStructures';
import { ODYSSEY_MISSIONS } from '../src/data/missions';
import { resolveResidueColor } from '../src/engine/geometry/colorPalettes';
import { parsePdbStructure } from '../src/engine/parsers';
import { buildGeminiRequestContents } from '../src/services/geminiCopilot';
import { parseUrlSceneState, serializeUrlSceneState } from '../src/services/urlStateSync';
import { resolveClinicalVariantsOnModel } from '../src/services/variantResolver';

describe('Deep-Link URLs, 3D ΔCα Coloring, Clinical Variant Overlay & Gemini Vision', () => {
  it('parses and serializes shareable deep-link scene URLs while rejecting invalid parameters', () => {
    const qs = serializeUrlSceneState({
      missionId: 'kras-sotorasib',
      mode: 'superpose',
      representation: 'pocket_focus',
      colorScheme: 'rmsd_deviation',
      surfaceMode: 'pocket_hologram',
      showVariants: true,
      focusResidue: 12,
    });

    const parsed = parseUrlSceneState(qs);
    expect(parsed).toEqual({
      missionId: 'kras-sotorasib',
      mode: 'superpose',
      representation: 'pocket_focus',
      colorScheme: 'rmsd_deviation',
      surfaceMode: 'pocket_hologram',
      showVariants: true,
      focusResidue: 12,
    });

    const sanitized = parseUrlSceneState('?pdb=INVALID_LONG&color=not_a_scheme&mode=bad');
    expect(sanitized.pdbId).toBeUndefined();
    expect(sanitized.colorScheme).toBeUndefined();
    expect(sanitized.mode).toBeUndefined();
  });

  it('maps per-residue ΔCα RMSD deviations across sapphire (rigid) -> amber -> crimson (loop shift)', () => {
    const pdb = buildProceduralFallbackPdb({ residueCount: 12, withLigand: false });
    const model = parsePdbStructure(pdb, { source: 'pdb' });

    const rigidRes = { ...model.residues[0], rmsdDeviation: 0.2 };
    const shiftRes = { ...model.residues[1], rmsdDeviation: 5.2 };

    const cRigid = resolveResidueColor(rigidRes, model, 'rmsd_deviation', new THREE.Color());
    const cShift = resolveResidueColor(shiftRes, model, 'rmsd_deviation', new THREE.Color());

    // Rigid residue has dominant blue channel; shifted loop residue has dominant red channel
    expect(cRigid.b).toBeGreaterThan(cRigid.r);
    expect(cShift.r).toBeGreaterThan(cShift.b);
  });

  it('resolves curated oncology variants and UniProt natural variants onto 3D coordinates', () => {
    const pdb = buildProceduralFallbackPdb({ residueCount: 96, withLigand: true });
    const model = parsePdbStructure(pdb, { source: 'pdb', uniprotId: 'P01116' });
    const krasMission = ODYSSEY_MISSIONS[0];

    const resolved = resolveClinicalVariantsOnModel({
      model,
      mission: krasMission,
      uniprotProfile: {
        accession: 'P01116',
        entryName: 'RASK_HUMAN',
        proteinName: 'GTPase KRas',
        geneName: 'KRAS',
        organism: 'Homo sapiens',
        sequenceLength: 189,
        functionSummary: '',
        pdbCrossRefs: [],
        chemblTargetId: 'CHEMBL2189121',
        features: [
          {
            type: 'Natural variant',
            description: 'in lung carcinoma; somatic mutation',
            start: 34,
            end: 34,
          },
        ],
      },
    });

    // KRAS G12C, G13D, Q61H, Y96D + UniProt variant at 34 all fall within 1..96
    expect(resolved.length).toBe(5);
    expect(resolved[0].site.mutation).toBe('G12C');
    expect(resolved.some((v) => v.matchedResSeq === 34)).toBe(true);
  });

  it('attaches base64 inline_data PNG frame to Gemini API contents when Multimodal Vision is enabled', () => {
    const fakePng = 'data:image/png;base64,' + 'A'.repeat(64);
    const contents = buildGeminiRequestContents({
      userPrompt: 'Describe the Switch-II pocket orientation in this view',
      history: [{ role: 'assistant', content: 'Ready.' }],
      visionSnapshotDataUrl: fakePng,
    });

    expect(contents.length).toBe(2);
    const lastTurn = contents[1];
    expect(lastTurn.role).toBe('user');
    expect(lastTurn.parts.length).toBe(2);
    expect(lastTurn.parts[0].inline_data).toEqual({
      mime_type: 'image/png',
      data: 'A'.repeat(64),
    });
    expect(lastTurn.parts[1].text).toContain('Switch-II pocket');
  });
});
