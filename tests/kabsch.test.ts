import { describe, expect, it } from 'vitest';
import { buildProceduralFallbackPdb } from '../src/data/fallbackStructures';
import { solveKabschPoints, superposeStructures } from '../src/engine/analysis/kabsch';
import { parsePdbStructure } from '../src/engine/parsers';
import type { Vec3 } from '../src/types/molecular';

function rotateAndTranslate(pt: Vec3, angleRad: number, shift: Vec3): Vec3 {
  const c = Math.cos(angleRad);
  const s = Math.sin(angleRad);
  // Rotate around Y then Z
  const x1 = pt.x * c + pt.z * s;
  const y1 = pt.y;
  const z1 = -pt.x * s + pt.z * c;

  const x2 = x1 * c - y1 * s;
  const y2 = x1 * s + y1 * c;
  const z2 = z1;

  return {
    x: x2 + shift.x,
    y: y2 + shift.y,
    z: z2 + shift.z,
  };
}

describe('Kabsch 3D SVD Rigid-Body Superposition & Sequence Alignment', () => {
  it('recovers exact 3D rotation and translation with near-zero RMSD and proper det(R) = +1', () => {
    const targetPts: Vec3[] = [
      { x: -4.2, y: 1.5, z: 2.3 },
      { x: 0.8, y: -3.1, z: 5.4 },
      { x: 6.1, y: 2.8, z: -1.9 },
      { x: 9.4, y: -0.7, z: 4.1 },
      { x: -2.5, y: 7.2, z: -4.8 },
      { x: 3.3, y: 5.0, z: 8.2 },
    ];

    const mobilePts = targetPts.map((p) =>
      rotateAndTranslate(p, 1.15, { x: 42.5, y: -19.3, z: 73.0 }),
    );

    const fit = solveKabschPoints(mobilePts, targetPts);
    expect(fit.rmsd).toBeLessThan(0.02);

    const R = fit.rotation;
    const det =
      R[0] * (R[4] * R[8] - R[5] * R[7]) -
      R[1] * (R[3] * R[8] - R[5] * R[6]) +
      R[2] * (R[3] * R[7] - R[4] * R[6]);
    expect(det).toBeCloseTo(1.0, 4);
  });

  it('aligns a truncated, residue-number-shifted crystal domain onto a full-length AlphaFold model via Smith-Waterman + Kabsch', () => {
    const fullPdb = buildProceduralFallbackPdb({ residueCount: 80, withLigand: false });
    const fullModel = parsePdbStructure(fullPdb, { id: 'AF-FULL', source: 'alphafold' });

    // Create a truncated sub-domain (residues 20..65) shifted by +100 in residue numbering and rotated/translated in 3D space
    const subAtoms = fullModel.atoms
      .filter((a) => !a.isHet && a.resSeq >= 20 && a.resSeq <= 65)
      .map((a) => {
        const tp = rotateAndTranslate(a, 0.82, { x: -35.0, y: 28.0, z: 14.0 });
        return {
          ...a,
          resSeq: a.resSeq + 100, // Simulates mature vs precursor numbering offset (like EGFR 1M17 vs P00533)
          x: tp.x,
          y: tp.y,
          z: tp.z,
        };
      });

    const fmt = (n: number) => n.toFixed(3).padStart(8, ' ');
    const truncatedPdbLines = subAtoms.map(
      (a, idx) =>
        `ATOM  ${String(idx + 1).padStart(5, ' ')}  ${a.name.padEnd(3, ' ')} ${a.resName.padStart(3, ' ')} A` +
        `${String(a.resSeq).padStart(4, ' ')}    ${fmt(a.x)}${fmt(a.y)}${fmt(a.z)}  1.00 22.00           ${a.element.padStart(2, ' ')}`,
    );
    const targetSubModel = parsePdbStructure(truncatedPdbLines.join('\n'), {
      id: 'SUB-PDB',
      source: 'pdb',
    });

    const { result } = superposeStructures(targetSubModel, fullModel);
    expect(result.alignedResidueCount).toBe(46);
    expect(result.rmsd).toBeLessThan(0.05);
  });
});
