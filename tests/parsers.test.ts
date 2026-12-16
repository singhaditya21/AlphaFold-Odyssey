import { describe, expect, it } from 'vitest';
import { buildProceduralFallbackPdb } from '../src/data/fallbackStructures';
import { buildMolecularSurfaceGeometry } from '../src/engine/analysis/marchingCubes';
import { buildCartoonRibbonGeometry } from '../src/engine/geometry/ribbonBuilder';
import { parseMmcifStructure, parsePdbStructure, parseStructureText } from '../src/engine/parsers';

describe('PDB & mmCIF Structural Parsers and 3D Geometry Builders', () => {
  it('parses PDB coordinates, secondary structure, bound ligand, pocket residues, and non-covalent contacts', () => {
    const pdbText = buildProceduralFallbackPdb({
      title: 'KRAS SYNTHETIC TEST COMPLEX',
      ligandCode: 'MOV',
      residueCount: 96,
      withLigand: true,
    });

    const model = parsePdbStructure(pdbText, {
      id: '6OIM_TEST',
      source: 'pdb',
      pdbId: '6OIM',
    });

    expect(model.residues.length).toBe(96);
    expect(model.chains.length).toBe(1);
    expect(model.chains[0].id).toBe('A');
    expect(model.secondaryStructureCounts.helix).toBeGreaterThan(20);
    expect(model.secondaryStructureCounts.sheet).toBeGreaterThan(18);

    // Bound ligand perception
    expect(model.ligands.length).toBe(1);
    expect(model.ligands[0].compId).toBe('MOV');
    expect(model.ligands[0].atomIndices.length).toBe(12);
    expect(model.ligands[0].bonds.length).toBeGreaterThan(8);

    // Active pocket & non-covalent interactions
    expect(model.pocketResidueIndices.length).toBeGreaterThan(4);
    expect(model.interactions.length).toBeGreaterThan(0);
    expect(model.boundingRadius).toBeGreaterThan(10);
  });

  it('infers secondary structure geometrically when HELIX and SHEET records are omitted', () => {
    const pdbWithoutHeaders = buildProceduralFallbackPdb({
      residueCount: 64,
      withLigand: false,
    })
      .split('\n')
      .filter((line) => !line.startsWith('HELIX') && !line.startsWith('SHEET'))
      .join('\n');

    const model = parseStructureText(pdbWithoutHeaders, 'pdb', { source: 'alphafold' });
    expect(model.residues.length).toBe(64);
    expect(model.secondaryStructureCounts.helix).toBeGreaterThan(10);
    expect(model.secondaryStructureCounts.sheet).toBeGreaterThan(6);
  });

  it('parses AlphaFold-style mmCIF loop tables and extracts per-residue pLDDT scores', () => {
    const sampleCif = `
data_AF-P01116-F1
_struct.title 'AlphaFold GTPase KRas'
loop_
_struct_conf.conf_type_id
_struct_conf.beg_auth_asym_id
_struct_conf.beg_auth_seq_id
_struct_conf.end_auth_seq_id
HELX_P A 1 3
loop_
_atom_site.group_PDB
_atom_site.id
_atom_site.type_symbol
_atom_site.label_atom_id
_atom_site.label_alt_id
_atom_site.label_comp_id
_atom_site.label_asym_id
_atom_site.auth_seq_id
_atom_site.pdbx_PDB_ins_code
_atom_site.Cartn_x
_atom_site.Cartn_y
_atom_site.Cartn_z
_atom_site.occupancy
_atom_site.B_iso_or_equiv
_atom_site.pdbx_PDB_model_num
ATOM 1 N  N  . MET A 1 ? 0.000 0.000 0.000 1.00 94.50 1
ATOM 2 C  CA . MET A 1 ? 1.450 0.000 0.000 1.00 94.50 1
ATOM 3 C  C  . MET A 1 ? 2.050 1.380 0.000 1.00 94.50 1
ATOM 4 O  O  . MET A 1 ? 1.350 2.390 0.000 1.00 94.50 1
ATOM 5 N  N  . THR A 2 ? 3.380 1.440 0.000 1.00 92.10 1
ATOM 6 C  CA . THR A 2 ? 4.120 2.700 0.200 1.00 92.10 1
ATOM 7 C  C  . THR A 2 ? 5.580 2.480 0.450 1.00 92.10 1
ATOM 8 O  O  . THR A 2 ? 6.120 1.370 0.420 1.00 92.10 1
ATOM 9 N  N  . GLU A 3 ? 6.240 3.600 0.720 1.00 42.00 1
ATOM 10 C CA . GLU A 3 ? 7.680 3.650 0.960 1.00 42.00 1
ATOM 11 C C  . GLU A 3 ? 8.320 4.980 0.720 1.00 42.00 1
ATOM 12 O O  . GLU A 3 ? 7.710 6.020 0.520 1.00 42.00 1
#
`;
    const model = parseMmcifStructure(sampleCif);
    expect(model.source).toBe('alphafold');
    expect(model.residues.length).toBe(3);
    expect(model.chains[0].sequence).toBe('MTE');
    expect(model.residues[0].plddt).toBeCloseTo(94.5, 1);
    expect(model.residues[2].plddt).toBeCloseTo(42.0, 1);
    expect(model.secondaryStructureCounts.helix).toBe(3);
  });

  it('builds extruded cartoon ribbon geometry with custom GLSL shader attributes and raycast lookup', () => {
    const pdb = buildProceduralFallbackPdb({ residueCount: 48, withLigand: true });
    const model = parsePdbStructure(pdb, { source: 'alphafold' });

    const bundle = buildCartoonRibbonGeometry(model, 'plddt', false);
    const pos = bundle.geometry.getAttribute('position');
    const resSeqAttr = bundle.geometry.getAttribute('aResidueSeq');
    const plddtAttr = bundle.geometry.getAttribute('aPlddt');
    const indexAttr = bundle.geometry.getIndex();

    expect(pos.count).toBeGreaterThan(200);
    expect(resSeqAttr.count).toBe(pos.count);
    expect(plddtAttr.count).toBe(pos.count);
    expect(indexAttr).not.toBeNull();
    expect(bundle.triangleToResidueIndex.length).toBe((indexAttr!.count) / 3);
  });

  it('extracts watertight Marching-Tetrahedra Gaussian surface meshes for pocket and full modes', () => {
    const pdb = buildProceduralFallbackPdb({ residueCount: 48, withLigand: true });
    const model = parsePdbStructure(pdb, { source: 'pdb' });

    const pocketGeo = buildMolecularSurfaceGeometry(model, 'pocket_hologram');
    const pocketPos = pocketGeo.getAttribute('position');
    const pocketCol = pocketGeo.getAttribute('color');
    expect(pocketPos.count).toBeGreaterThan(60);
    expect(pocketCol.count).toBe(pocketPos.count);

    const fullGeo = buildMolecularSurfaceGeometry(model, 'full_electrostatic');
    expect(fullGeo.getAttribute('position').count).toBeGreaterThan(120);
  });
});
