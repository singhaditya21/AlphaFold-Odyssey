import { describe, expect, it } from 'vitest';
import { buildProceduralFallbackPdb } from '../src/data/fallbackStructures';
import { ODYSSEY_MISSIONS } from '../src/data/missions';
import { parsePdbStructure } from '../src/engine/parsers';
import {
  extractSceneActionsFromText,
  generateLocalStructuralAnalysis,
} from '../src/services/geminiCopilot';

describe('Gemini AI Copilot Scene-Action Protocol & Local Structural Intelligence', () => {
  it('extracts executable 3D scene commands and strips action tags from assistant prose', () => {
    const raw = `Sotorasib forms a covalent bond with Cys12 inside the cryptic Switch-II groove.
[[ACTION:FLY_RESIDUE:12:Fly to Cys12]]
[[ACTION:HIGHLIGHT_RANGE:58-72:Highlight Switch-II]]
[[ACTION:SURFACE:pocket_hologram:Pocket Hologram]]
[[ACTION:SUPERPOSE:Superpose AF & PDB]]`;

    const { cleanText, actions } = extractSceneActionsFromText(raw);
    expect(cleanText).toBe(
      'Sotorasib forms a covalent bond with Cys12 inside the cryptic Switch-II groove.',
    );
    expect(actions.length).toBe(4);
    expect(actions[0]).toEqual({
      label: 'Fly to Cys12',
      command: { type: 'fly_to_residue', resSeq: 12 },
    });
    expect(actions[1]).toEqual({
      label: 'Highlight Switch-II',
      command: { type: 'highlight_range', startRes: 58, endRes: 72 },
    });
    expect(actions[2].command).toEqual({
      type: 'set_surface_mode',
      surface: 'pocket_hologram',
    });
    expect(actions[3].command).toEqual({
      type: 'toggle_superposition',
    });
  });

  it('synthesizes quantitative binding-pocket and pLDDT analyses with 3D Pilot chips when offline/keyless', () => {
    const pdb = buildProceduralFallbackPdb({ ligandCode: 'MOV', withLigand: true });
    const model = parsePdbStructure(pdb, { title: 'KRAS G12C Complex', source: 'pdb' });
    const mission = ODYSSEY_MISSIONS[0];

    const pocketReply = generateLocalStructuralAnalysis('Explain drug binding pocket interactions', {
      model,
      mission,
      paeData: null,
      chemblProfile: mission.curatedChemblProfile,
      uniprotProfile: null,
      superposition: null,
    });

    expect(pocketReply.content).toContain('MOV');
    expect(pocketReply.content).toContain('SOTORASIB');
    expect(pocketReply.actions.length).toBeGreaterThan(0);

    const plddtReply = generateLocalStructuralAnalysis('Analyze pLDDT confidence & disorder', {
      model,
      mission,
      paeData: null,
      chemblProfile: mission.curatedChemblProfile,
      uniprotProfile: null,
      superposition: null,
    });

    expect(plddtReply.content).toContain('Confidence Distribution');
    expect(plddtReply.actions.some((a) => a.command.type === 'set_color_scheme')).toBe(true);
  });
});
