import type { PaeData, ResidueRecord, RigidDomain, StructureModel } from '../types/molecular';

/**
 * Sliding-window sub-domain detection & global domain merging ported from
 * AlphaFold Database PAE heuristics:
 * - Groups contiguous residues whose symmetric recent-window PAE < 7.0 Å (min size 35 aa)
 * - Merges adjacent sub-domains whose interface PAE < 14.5 Å
 */
export function detectRigidDomainsFromPae(
  paeMatrix: number[][],
  residuesPlddt?: number[],
  distanceCutoff = 7.0,
  minDomainSize = 35,
  mergeCutoff = 14.5,
): RigidDomain[] {
  const nRes = paeMatrix.length;
  if (nRes === 0) return [];

  const subDomains: Array<[number, number]> = [];
  let current: number[] = [];

  for (let i = 0; i < nRes; i++) {
    if (current.length === 0) {
      current.push(i);
      continue;
    }

    const winSize = Math.min(20, current.length);
    let paeSum = 0;
    for (let k = current.length - winSize; k < current.length; k++) {
      const r = current[k];
      paeSum += (paeMatrix[r]?.[i] ?? 30) + (paeMatrix[i]?.[r] ?? 30);
    }
    const avgPae = paeSum / (2.0 * winSize);

    if (avgPae < distanceCutoff) {
      current.push(i);
    } else {
      if (current.length >= minDomainSize) {
        subDomains.push([current[0] + 1, current[current.length - 1] + 1]);
      }
      current = [i];
    }
  }

  if (current.length >= minDomainSize) {
    subDomains.push([current[0] + 1, current[current.length - 1] + 1]);
  }

  if (subDomains.length === 0) return [];

  const merged: Array<[number, number]> = [subDomains[0]];
  for (let i = 1; i < subDomains.length; i++) {
    const prev = merged[merged.length - 1];
    const curr = subDomains[i];

    const prevEnd = prev[1] - 1;
    const currStart = curr[0] - 1;
    const lookback = Math.max(prev[0] - 1, prevEnd - 28);
    const lookfwd = Math.min(curr[1] - 1, currStart + 28);

    let sum = 0;
    let pairs = 0;
    for (let r1 = lookback; r1 <= prevEnd; r1++) {
      for (let r2 = currStart; r2 <= lookfwd; r2++) {
        sum += (paeMatrix[r1]?.[r2] ?? 30) + (paeMatrix[r2]?.[r1] ?? 30);
        pairs += 2;
      }
    }

    if (pairs > 0 && sum / pairs < mergeCutoff) {
      prev[1] = curr[1];
    } else {
      merged.push(curr);
    }
  }

  const finalSpans = merged.filter(([s, e]) => e - s + 1 >= Math.min(42, Math.floor(nRes * 0.2)));

  return finalSpans.map(([startResidue, endResidue], idx) => {
    let plddtSum = 0;
    let plddtCount = 0;
    if (residuesPlddt && residuesPlddt.length >= endResidue) {
      for (let r = startResidue - 1; r < endResidue; r++) {
        plddtSum += residuesPlddt[r];
        plddtCount++;
      }
    }

    // Sample intra-domain mean PAE
    let paeSum = 0;
    let paeCount = 0;
    const step = Math.max(1, Math.floor((endResidue - startResidue) / 24));
    for (let r1 = startResidue - 1; r1 < endResidue; r1 += step) {
      for (let r2 = startResidue - 1; r2 < endResidue; r2 += step) {
        paeSum += paeMatrix[r1]?.[r2] ?? 0;
        paeCount++;
      }
    }

    return {
      id: idx + 1,
      startResidue,
      endResidue,
      meanPlddt: plddtCount > 0 ? Number((plddtSum / plddtCount).toFixed(1)) : 88.0,
      meanIntraPae: paeCount > 0 ? Number((paeSum / paeCount).toFixed(1)) : 3.2,
      label: `Domain ${idx + 1} (${startResidue}–${endResidue})`,
    };
  });
}

export function parseAlphaFoldPaeJson(
  rawPayload: unknown,
  uniprotId: string,
  residuesPlddt?: number[],
): PaeData | null {
  const root = Array.isArray(rawPayload) ? rawPayload[0] : rawPayload;
  if (!root || typeof root !== 'object') return null;

  const obj = root as Record<string, unknown>;
  let matrix: number[][] | null = null;

  if (Array.isArray(obj.predicted_aligned_error)) {
    matrix = obj.predicted_aligned_error as number[][];
  } else if (Array.isArray(obj.pae)) {
    matrix = obj.pae as number[][];
  }

  if (!matrix || matrix.length === 0) return null;

  const maxError =
    typeof obj.max_predicted_aligned_error === 'number' ? obj.max_predicted_aligned_error : 31.75;
  const domains = detectRigidDomainsFromPae(matrix, residuesPlddt);

  const interDomainSummary =
    domains.length === 0
      ? 'No large rigid globular domains detected (predominantly flexible or short peptide).'
      : domains.length === 1
        ? `Single globally rigid domain spanning residues ${domains[0].startResidue}–${domains[0].endResidue} (mean intra-PAE ${domains[0].meanIntraPae} Å).`
        : `${domains.length} distinct rigid domains detected (${domains.map((d) => `${d.startResidue}–${d.endResidue}`).join(', ')}); inspect off-diagonal PAE blocks for inter-domain packing confidence.`;

  return {
    uniprotId,
    size: matrix.length,
    matrix,
    maxError,
    domains,
    interDomainSummary,
  };
}

/**
 * Generates an instant structure-derived PAE approximation from 3D Cα spatial proximity
 * and per-residue pLDDT/B-factor uncertainty when viewing experimental PDBs, custom uploads,
 * or while an oversized multi-megabyte remote PAE file is streaming.
 */
export function synthesizeStructuralPaeApproximation(model: StructureModel): PaeData {
  const n = Math.min(model.residues.length, 420);
  const stride = Math.max(1, Math.floor(model.residues.length / n));
  const sampled: ResidueRecord[] = [];
  for (let i = 0; i < model.residues.length && sampled.length < n; i += stride) {
    sampled.push(model.residues[i]);
  }

  const size = sampled.length;
  const matrix: number[][] = new Array(size);

  for (let i = 0; i < size; i++) {
    const row = new Array<number>(size);
    const rA = sampled[i];
    const uncA = model.source === 'alphafold' ? Math.max(0, 100 - rA.plddt) * 0.28 : Math.min(18, rA.plddt * 0.16);

    for (let j = 0; j < size; j++) {
      if (i === j) {
        row[j] = 0.6;
        continue;
      }
      const rB = sampled[j];
      const uncB = model.source === 'alphafold' ? Math.max(0, 100 - rB.plddt) * 0.28 : Math.min(18, rB.plddt * 0.16);
      const dx = rA.center.x - rB.center.x;
      const dy = rA.center.y - rB.center.y;
      const dz = rA.center.z - rB.center.z;
      const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
      const val = Math.min(31.75, 1.4 + dist * 0.14 + (uncA + uncB) * 0.85);
      row[j] = Number(val.toFixed(1));
    }
    matrix[i] = row;
  }

  const domains = detectRigidDomainsFromPae(
    matrix,
    sampled.map((r) => (model.source === 'alphafold' ? r.plddt : 88)),
  ).map((d) => ({
    ...d,
    startResidue: sampled[Math.max(0, d.startResidue - 1)]?.resSeq ?? d.startResidue,
    endResidue: sampled[Math.min(size - 1, d.endResidue - 1)]?.resSeq ?? d.endResidue,
    label: `Region ${d.id} (${sampled[Math.max(0, d.startResidue - 1)]?.resSeq ?? d.startResidue}–${sampled[Math.min(size - 1, d.endResidue - 1)]?.resSeq ?? d.endResidue})`,
  }));

  return {
    uniprotId: model.uniprotId ?? model.pdbId ?? model.id,
    size,
    matrix,
    maxError: 31.75,
    domains,
    interDomainSummary:
      model.source === 'pdb'
        ? 'Spatial Cα contact & B-factor rigidity map derived from experimental coordinates.'
        : 'Estimated positional error matrix derived from local pLDDT confidence and 3D Cα packing.',
  };
}
