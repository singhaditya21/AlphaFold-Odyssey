import type { AtomRecord, ResidueRecord, StructureModel, SuperpositionResult, Vec3 } from '../../types/molecular';
import { NUCLEOTIDE_RESIDUES } from '../parsers/aminoAcids';

interface AlignedPair {
  targetRes: ResidueRecord;
  mobileRes: ResidueRecord;
  targetCa: AtomRecord;
  mobileCa: AtomRecord;
}

/**
 * Smith-Waterman local sequence alignment to pair equivalent Cα residues
 * across two chains—even when residue numbering is shifted (e.g. mature peptide
 * numbering in PDB 1M17 vs full precursor numbering in UniProt/AlphaFold P00533).
 */
function alignResidueSequences(targetChain: ResidueRecord[], mobileChain: ResidueRecord[]): Array<[ResidueRecord, ResidueRecord]> {
  const n = targetChain.length;
  const m = mobileChain.length;
  if (n === 0 || m === 0) return [];

  const MATCH = 3;
  const MISMATCH = -1;
  const GAP = -2;

  const cols = m + 1;
  const score = new Int16Array((n + 1) * cols);
  // 0 = stop, 1 = diag, 2 = up (gap in mobile), 3 = left (gap in target)
  const trace = new Uint8Array((n + 1) * cols);

  let bestScore = 0;
  let bestI = 0;
  let bestJ = 0;

  for (let i = 1; i <= n; i++) {
    const cA = targetChain[i - 1].singleLetter;
    const rowOffset = i * cols;
    const prevOffset = (i - 1) * cols;

    for (let j = 1; j <= m; j++) {
      const cB = mobileChain[j - 1].singleLetter;
      const diag = score[prevOffset + (j - 1)] + (cA === cB && cA !== 'X' ? MATCH : MISMATCH);
      const up = score[prevOffset + j] + GAP;
      const left = score[rowOffset + (j - 1)] + GAP;

      let cell = 0;
      let dir = 0;
      if (diag >= up && diag >= left && diag > 0) {
        cell = diag;
        dir = 1;
      } else if (up >= left && up > 0) {
        cell = up;
        dir = 2;
      } else if (left > 0) {
        cell = left;
        dir = 3;
      }

      score[rowOffset + j] = cell;
      trace[rowOffset + j] = dir;

      if (cell > bestScore) {
        bestScore = cell;
        bestI = i;
        bestJ = j;
      }
    }
  }

  const pairs: Array<[ResidueRecord, ResidueRecord]> = [];
  let i = bestI;
  let j = bestJ;

  while (i > 0 && j > 0) {
    const dir = trace[i * cols + j];
    if (dir === 0) break;
    if (dir === 1) {
      pairs.push([targetChain[i - 1], mobileChain[j - 1]]);
      i--;
      j--;
    } else if (dir === 2) {
      i--;
    } else {
      j--;
    }
  }

  pairs.reverse();
  return pairs;
}

/**
 * Exact 3x3 symmetric Jacobi eigenvalue decomposition for A = H^T * H.
 */
function jacobiEigen3x3(A: number[]): { values: number[]; vectors: number[] } {
  const a = [...A];
  // V starts as 3x3 identity (column-major eigenvectors stored row-major: V[row*3 + col])
  const v = [1, 0, 0, 0, 1, 0, 0, 0, 1];

  const pairs: Array<[number, number]> = [
    [0, 1],
    [0, 2],
    [1, 2],
  ];

  for (let sweep = 0; sweep < 25; sweep++) {
    let offDiagNorm = 0;
    for (const [p, q] of pairs) {
      offDiagNorm += Math.abs(a[p * 3 + q]);
    }
    if (offDiagNorm < 1e-12) break;

    for (const [p, q] of pairs) {
      const apq = a[p * 3 + q];
      if (Math.abs(apq) < 1e-13) continue;

      const app = a[p * 3 + p];
      const aqq = a[q * 3 + q];
      const tau = (aqq - app) / (2 * apq);
      const t = tau >= 0 ? 1 / (tau + Math.sqrt(1 + tau * tau)) : -1 / (-tau + Math.sqrt(1 + tau * tau));
      const c = 1 / Math.sqrt(1 + t * t);
      const s = t * c;

      a[p * 3 + p] = app - t * apq;
      a[q * 3 + q] = aqq + t * apq;
      a[p * 3 + q] = 0;
      a[q * 3 + p] = 0;

      for (let r = 0; r < 3; r++) {
        if (r !== p && r !== q) {
          const arp = a[r * 3 + p];
          const arq = a[r * 3 + q];
          a[r * 3 + p] = c * arp - s * arq;
          a[p * 3 + r] = a[r * 3 + p];
          a[r * 3 + q] = s * arp + c * arq;
          a[q * 3 + r] = a[r * 3 + q];
        }
      }

      for (let r = 0; r < 3; r++) {
        const vrp = v[r * 3 + p];
        const vrq = v[r * 3 + q];
        v[r * 3 + p] = c * vrp - s * vrq;
        v[r * 3 + q] = s * vrp + c * vrq;
      }
    }
  }

  // Sort eigenvalues descending
  const indices = [0, 1, 2].sort((i, j) => a[j * 3 + j] - a[i * 3 + i]);
  const values = indices.map((idx) => Math.max(0, a[idx * 3 + idx]));
  const vectors = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  for (let col = 0; col < 3; col++) {
    const srcCol = indices[col];
    for (let row = 0; row < 3; row++) {
      vectors[row * 3 + col] = v[row * 3 + srcCol];
    }
  }

  return { values, vectors };
}

function matMul3(A: number[], B: number[]): number[] {
  const C = new Array(9).fill(0);
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      C[r * 3 + c] =
        A[r * 3 + 0] * B[0 * 3 + c] +
        A[r * 3 + 1] * B[1 * 3 + c] +
        A[r * 3 + 2] * B[2 * 3 + c];
    }
  }
  return C;
}

function transpose3(A: number[]): number[] {
  return [A[0], A[3], A[6], A[1], A[4], A[7], A[2], A[5], A[8]];
}

function det3(M: number[]): number {
  return (
    M[0] * (M[4] * M[8] - M[5] * M[7]) -
    M[1] * (M[3] * M[8] - M[5] * M[6]) +
    M[2] * (M[3] * M[7] - M[4] * M[6])
  );
}

function cross3(a: number[], b: number[]): number[] {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

function normalizeVec3(v: number[]): number[] {
  const len = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]);
  if (len < 1e-12) return [0, 0, 0];
  return [v[0] / len, v[1] / len, v[2] / len];
}

/**
 * Solves for optimal rigid rotation R and centroids mapping mobile points P onto target points Q:
 *   q_i ≈ R * (p_i - centroidP) + centroidQ
 */
export function solveKabschPoints(mobilePts: Vec3[], targetPts: Vec3[]): {
  rotation: number[];
  mobileCentroid: Vec3;
  targetCentroid: Vec3;
  rmsd: number;
} {
  const n = Math.min(mobilePts.length, targetPts.length);
  if (n < 3) {
    return {
      rotation: [1, 0, 0, 0, 1, 0, 0, 0, 1],
      mobileCentroid: { x: 0, y: 0, z: 0 },
      targetCentroid: { x: 0, y: 0, z: 0 },
      rmsd: 0,
    };
  }

  let px = 0;
  let py = 0;
  let pz = 0;
  let qx = 0;
  let qy = 0;
  let qz = 0;
  for (let i = 0; i < n; i++) {
    px += mobilePts[i].x;
    py += mobilePts[i].y;
    pz += mobilePts[i].z;
    qx += targetPts[i].x;
    qy += targetPts[i].y;
    qz += targetPts[i].z;
  }
  const mobileCentroid = { x: px / n, y: py / n, z: pz / n };
  const targetCentroid = { x: qx / n, y: qy / n, z: qz / n };

  // Cross-covariance H = Q_centered^T * P_centered (so R ≈ U * V^T)
  const H = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  for (let i = 0; i < n; i++) {
    const p = [
      mobilePts[i].x - mobileCentroid.x,
      mobilePts[i].y - mobileCentroid.y,
      mobilePts[i].z - mobileCentroid.z,
    ];
    const q = [
      targetPts[i].x - targetCentroid.x,
      targetPts[i].y - targetCentroid.y,
      targetPts[i].z - targetCentroid.z,
    ];
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        H[r * 3 + c] += q[r] * p[c];
      }
    }
  }

  // SVD of H via eigendecomposition of H^T * H = V * Σ^2 * V^T
  const HtH = matMul3(transpose3(H), H);
  const { values, vectors: V } = jacobiEigen3x3(HtH);

  // Enforce right-handed V
  let v0 = [V[0], V[3], V[6]];
  let v1 = [V[1], V[4], V[7]];
  let v2 = cross3(v0, v1);
  v0 = normalizeVec3(v0);
  v1 = normalizeVec3(v1);
  v2 = normalizeVec3(v2);

  const Vrh = [
    v0[0], v1[0], v2[0],
    v0[1], v1[1], v2[1],
    v0[2], v1[2], v2[2],
  ];

  // Compute U columns u_k = (H * v_k) / sigma_k
  const mulHv = (vec: number[]) => [
    H[0] * vec[0] + H[1] * vec[1] + H[2] * vec[2],
    H[3] * vec[0] + H[4] * vec[1] + H[5] * vec[2],
    H[6] * vec[0] + H[7] * vec[1] + H[8] * vec[2],
  ];

  let u0 = values[0] > 1e-10 ? normalizeVec3(mulHv(v0)) : [1, 0, 0];
  let u1 = values[1] > 1e-10 ? normalizeVec3(mulHv(v1)) : [0, 1, 0];
  // Orthogonalize u1 against u0 for numerical stability
  const dot01 = u0[0] * u1[0] + u0[1] * u1[1] + u0[2] * u1[2];
  u1 = normalizeVec3([u1[0] - dot01 * u0[0], u1[1] - dot01 * u0[1], u1[2] - dot01 * u0[2]]);
  let u2 = cross3(u0, u1);
  u2 = normalizeVec3(u2);

  // Check sign of det(H) so reflections are prevented (det(R) = +1 guaranteed because both U and Vrh are right-handed!)
  if (det3(H) < 0) {
    // Flip sign of third singular vector if needed? No: since u2 = u0 x u1 and v2 = v0 x v1,
    // both U and Vrh already have det = +1, so R = U * Vrh^T AUTOMATICALLY has det(R) = +1 (proper rotation)!
  }

  const U = [
    u0[0], u1[0], u2[0],
    u0[1], u1[1], u2[1],
    u0[2], u1[2], u2[2],
  ];

  const R = matMul3(U, transpose3(Vrh));

  let sqErr = 0;
  for (let i = 0; i < n; i++) {
    const dxp = mobilePts[i].x - mobileCentroid.x;
    const dyp = mobilePts[i].y - mobileCentroid.y;
    const dzp = mobilePts[i].z - mobileCentroid.z;

    const rx = R[0] * dxp + R[1] * dyp + R[2] * dzp + targetCentroid.x;
    const ry = R[3] * dxp + R[4] * dyp + R[5] * dzp + targetCentroid.y;
    const rz = R[6] * dxp + R[7] * dyp + R[8] * dzp + targetCentroid.z;

    const ex = rx - targetPts[i].x;
    const ey = ry - targetPts[i].y;
    const ez = rz - targetPts[i].z;
    sqErr += ex * ex + ey * ey + ez * ez;
  }

  return {
    rotation: R,
    mobileCentroid,
    targetCentroid,
    rmsd: Number(Math.sqrt(sqErr / n).toFixed(2)),
  };
}

function selectPrimaryProteinResidues(model: StructureModel): ResidueRecord[] {
  // Choose longest polypeptide (non-nucleotide) chain
  let best: ResidueRecord[] = [];
  for (const chain of model.chains) {
    const poly = chain.residueIndices
      .map((i) => model.residues[i])
      .filter((r) => r.caAtomIndex >= 0 && !NUCLEOTIDE_RESIDUES.has(r.resName));
    if (poly.length > best.length) {
      best = poly;
    }
  }
  return best;
}

/**
 * Superposes `mobileModel` (e.g., AlphaFold prediction) onto `targetModel` (e.g., Holo PDB crystal)
 * using Smith-Waterman sequence pairing + 2-pass outlier-trimmed Kabsch SVD alignment.
 * Returns a transformed clone of `mobileModel` plus quantitative RMSD metrics.
 */
export function superposeStructures(
  targetModel: StructureModel,
  mobileModel: StructureModel,
): { alignedMobileModel: StructureModel; result: SuperpositionResult } {
  const targetChain = selectPrimaryProteinResidues(targetModel);
  const mobileChain = selectPrimaryProteinResidues(mobileModel);

  const rawPairs = alignResidueSequences(targetChain, mobileChain);
  const pairs: AlignedPair[] = rawPairs.map(([tRes, mRes]) => ({
    targetRes: tRes,
    mobileRes: mRes,
    targetCa: targetModel.atoms[tRes.caAtomIndex],
    mobileCa: mobileModel.atoms[mRes.caAtomIndex],
  }));

  if (pairs.length < 4) {
    return {
      alignedMobileModel: mobileModel,
      result: {
        alignedResidueCount: pairs.length,
        rmsd: 0,
        perResidueDeviations: [],
        rotationMatrix: [1, 0, 0, 0, 1, 0, 0, 0, 1],
        translation: { x: 0, y: 0, z: 0 },
        mobileCentroid: mobileModel.center,
        targetCentroid: targetModel.center,
      },
    };
  }

  // Pass 1: Global Kabsch fit across all sequence-aligned residues
  let fit = solveKabschPoints(
    pairs.map((p) => p.mobileCa),
    pairs.map((p) => p.targetCa),
  );

  const transformPoint = (pt: Vec3, f: typeof fit): Vec3 => {
    const dx = pt.x - f.mobileCentroid.x;
    const dy = pt.y - f.mobileCentroid.y;
    const dz = pt.z - f.mobileCentroid.z;
    return {
      x: f.rotation[0] * dx + f.rotation[1] * dy + f.rotation[2] * dz + f.targetCentroid.x,
      y: f.rotation[3] * dx + f.rotation[4] * dy + f.rotation[5] * dz + f.targetCentroid.y,
      z: f.rotation[6] * dx + f.rotation[7] * dy + f.rotation[8] * dz + f.targetCentroid.z,
    };
  };

  // Pass 2: Outlier rejection (trim flexible loops > 4.5 Å if >= 25 core residues remain, just like PyMOL align)
  let corePairs = pairs;
  if (pairs.length >= 30) {
    const filtered = pairs.filter((p) => {
      const tp = transformPoint(p.mobileCa, fit);
      const d2 = (tp.x - p.targetCa.x) ** 2 + (tp.y - p.targetCa.y) ** 2 + (tp.z - p.targetCa.z) ** 2;
      return d2 <= 4.5 * 4.5;
    });
    if (filtered.length >= Math.max(20, Math.floor(pairs.length * 0.45))) {
      corePairs = filtered;
      fit = solveKabschPoints(
        corePairs.map((p) => p.mobileCa),
        corePairs.map((p) => p.targetCa),
      );
    }
  }

  const targetDevByResIndex = new Map<number, number>();
  const mobileDevByResIndex = new Map<number, number>();

  const perResidueDeviations = pairs.map((p) => {
    const tp = transformPoint(p.mobileCa, fit);
    const dist = Math.sqrt(
      (tp.x - p.targetCa.x) ** 2 + (tp.y - p.targetCa.y) ** 2 + (tp.z - p.targetCa.z) ** 2,
    );
    const rounded = Number(dist.toFixed(2));
    targetDevByResIndex.set(p.targetRes.index, rounded);
    mobileDevByResIndex.set(p.mobileRes.index, rounded);
    return {
      targetResSeq: p.targetRes.resSeq,
      mobileResSeq: p.mobileRes.resSeq,
      singleLetter: p.targetRes.singleLetter,
      distance: rounded,
    };
  });

  // Annotate targetModel residues in-place with per-residue ΔCα deviation for 3D RMSD heatmap coloring
  for (const r of targetModel.residues) {
    r.rmsdDeviation = targetDevByResIndex.get(r.index);
  }

  // Clone mobileModel with transformed coordinates
  const transformedAtoms = mobileModel.atoms.map((a) => {
    const tp = transformPoint(a, fit);
    return { ...a, x: tp.x, y: tp.y, z: tp.z };
  });

  const transformedResidues = mobileModel.residues.map((r) => ({
    ...r,
    center: transformPoint(r.center, fit),
    rmsdDeviation: mobileDevByResIndex.get(r.index),
  }));

  const transformedLigands = mobileModel.ligands.map((l) => ({
    ...l,
    center: transformPoint(l.center, fit),
  }));

  const transformedInteractions = mobileModel.interactions.map((ix) => ({
    ...ix,
    from: transformPoint(ix.from, fit),
    to: transformPoint(ix.to, fit),
  }));

  const alignedMobileModel: StructureModel = {
    ...mobileModel,
    atoms: transformedAtoms,
    residues: transformedResidues,
    ligands: transformedLigands,
    interactions: transformedInteractions,
    center: transformPoint(mobileModel.center, fit),
  };

  return {
    alignedMobileModel,
    result: {
      alignedResidueCount: corePairs.length,
      rmsd: fit.rmsd,
      perResidueDeviations,
      rotationMatrix: fit.rotation,
      translation: {
        x: fit.targetCentroid.x - fit.mobileCentroid.x,
        y: fit.targetCentroid.y - fit.mobileCentroid.y,
        z: fit.targetCentroid.z - fit.mobileCentroid.z,
      },
      mobileCentroid: fit.mobileCentroid,
      targetCentroid: fit.targetCentroid,
    },
  };
}
