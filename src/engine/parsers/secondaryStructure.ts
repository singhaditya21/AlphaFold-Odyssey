import type { AtomRecord, ResidueRecord, SecondaryStructureType } from '../../types/molecular';
import { NUCLEOTIDE_RESIDUES } from './aminoAcids';

export interface SecondaryStructureSpan {
  chainId: string;
  startResSeq: number;
  endResSeq: number;
  type: SecondaryStructureType;
}

function dist(a: AtomRecord, b: AtomRecord): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  const dz = a.z - b.z;
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

/**
 * Assigns secondary structure ('helix' | 'sheet' | 'coil') to all residues.
 * Uses explicit HELIX/SHEET or mmCIF _struct_conf spans when present, and runs
 * a fast Cα distance & local geometry heuristic per chain when explicit annotations are absent.
 */
export function assignSecondaryStructure(
  residues: ResidueRecord[],
  atoms: AtomRecord[],
  explicitSpans: SecondaryStructureSpan[],
): void {
  if (explicitSpans.length > 0) {
    for (const res of residues) {
      res.secondaryStructure = 'coil';
      for (const span of explicitSpans) {
        if (
          res.chainId === span.chainId &&
          res.resSeq >= span.startResSeq &&
          res.resSeq <= span.endResSeq
        ) {
          res.secondaryStructure = span.type;
          break;
        }
      }
    }
    return;
  }

  // Group residues by chain for geometric secondary structure inference
  const byChain = new Map<string, ResidueRecord[]>();
  for (const res of residues) {
    const arr = byChain.get(res.chainId) ?? [];
    arr.push(res);
    byChain.set(res.chainId, arr);
  }

  for (const chainRes of byChain.values()) {
    const n = chainRes.length;
    const rawTags: SecondaryStructureType[] = new Array(n).fill('coil');

    for (let i = 0; i < n; i++) {
      const r0 = chainRes[i];
      if (NUCLEOTIDE_RESIDUES.has(r0.resName)) {
        rawTags[i] = 'helix';
        continue;
      }
      if (i + 4 < n) {
        const ca0 = r0.caAtomIndex >= 0 ? atoms[r0.caAtomIndex] : null;
        const ca2 = chainRes[i + 2].caAtomIndex >= 0 ? atoms[chainRes[i + 2].caAtomIndex] : null;
        const ca3 = chainRes[i + 3].caAtomIndex >= 0 ? atoms[chainRes[i + 3].caAtomIndex] : null;
        const ca4 = chainRes[i + 4].caAtomIndex >= 0 ? atoms[chainRes[i + 4].caAtomIndex] : null;

        if (ca0 && ca2 && ca3 && ca4) {
          const d2 = dist(ca0, ca2);
          const d3 = dist(ca0, ca3);
          const d4 = dist(ca0, ca4);

          // Canonical α-helix Cα distances: d(i,i+2) ~ 5.4 Å, d(i,i+3) ~ 5.1 Å, d(i,i+4) ~ 6.2 Å
          if (d2 >= 4.8 && d2 <= 6.0 && d3 >= 4.5 && d3 <= 5.9 && d4 >= 5.3 && d4 <= 7.0) {
            rawTags[i] = 'helix';
            rawTags[i + 1] = 'helix';
            rawTags[i + 2] = 'helix';
            rawTags[i + 3] = 'helix';
          } else if (d2 >= 6.2 && d3 >= 9.0 && d4 >= 11.8) {
            // Extended β-strand geometry: d(i,i+2) ~ 6.7 Å, d(i,i+3) ~ 10.0 Å, d(i,i+4) ~ 13.2 Å
            if (rawTags[i] === 'coil') rawTags[i] = 'sheet';
            if (rawTags[i + 1] === 'coil') rawTags[i + 1] = 'sheet';
            if (rawTags[i + 2] === 'coil') rawTags[i + 2] = 'sheet';
          }
        }
      }
    }

    // Smooth isolated 1-residue flickers
    for (let i = 1; i < n - 1; i++) {
      if (rawTags[i] !== rawTags[i - 1] && rawTags[i - 1] === rawTags[i + 1]) {
        rawTags[i] = rawTags[i - 1];
      }
    }

    for (let i = 0; i < n; i++) {
      chainRes[i].secondaryStructure = rawTags[i];
    }
  }
}
