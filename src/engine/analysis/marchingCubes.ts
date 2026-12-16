import * as THREE from 'three';
import type { AtomRecord, StructureModel } from '../../types/molecular';
import type { SurfaceMode } from '../../types/odyssey';
import { getPlddtColorHex } from '../geometry/colorPalettes';

// 8 corners of a unit voxel cube:
// 0:(0,0,0), 1:(1,0,0), 2:(1,1,0), 3:(0,1,0), 4:(0,0,1), 5:(1,0,1), 6:(1,1,1), 7:(0,1,1)
const CUBE_CORNERS: ReadonlyArray<[number, number, number]> = [
  [0, 0, 0],
  [1, 0, 0],
  [1, 1, 0],
  [0, 1, 0],
  [0, 0, 1],
  [1, 0, 1],
  [1, 1, 1],
  [0, 1, 1],
];

// Kuhn 6-tetrahedra decomposition sharing main diagonal (0 -> 6), consistently oriented
const KUHN_TETRAHEDRA: ReadonlyArray<[number, number, number, number]> = [
  [0, 5, 1, 6],
  [0, 1, 2, 6],
  [0, 2, 3, 6],
  [0, 3, 7, 6],
  [0, 7, 4, 6],
  [0, 4, 5, 6],
];

function electrostaticChargeWeight(atom: AtomRecord): number {
  if (['ASP', 'GLU'].includes(atom.resName) && atom.element === 'O') return -1.0;
  if (['LYS', 'ARG', 'HIS'].includes(atom.resName) && atom.element === 'N') return 1.0;
  if (atom.element === 'O') return -0.45;
  if (atom.element === 'N') return 0.45;
  return 0.0;
}

/**
 * Generates a smooth, watertight 3D molecular Gaussian electron-density isosurface
 * via Marching Tetrahedra (either localized around the binding pocket or across the full fold),
 * complete with analytical gradient normals and scientific vertex colors.
 */
export function buildMolecularSurfaceGeometry(
  model: StructureModel,
  mode: Exclude<SurfaceMode, 'none'>,
): THREE.BufferGeometry {
  // Collect source atoms
  let sourceAtoms: AtomRecord[] = [];

  if (mode === 'pocket_hologram' && model.pocketResidueIndices.length > 0) {
    for (const rIdx of model.pocketResidueIndices) {
      const res = model.residues[rIdx];
      for (const aIdx of res.atomIndices) {
        sourceAtoms.push(model.atoms[aIdx]);
      }
    }
  } else {
    // Full structure: subsample to Cα + CB/O if atom count > 3,500 to keep generation < 20ms
    const polymerAtoms = model.atoms.filter((a) => !a.isHet);
    if (polymerAtoms.length > 3500) {
      sourceAtoms = polymerAtoms.filter((a) => a.name === 'CA' || a.name === 'CB' || a.name === 'O');
    } else {
      sourceAtoms = polymerAtoms;
    }
  }

  if (sourceAtoms.length === 0) {
    return new THREE.BufferGeometry();
  }

  const padding = mode === 'pocket_hologram' ? 3.8 : 4.4;
  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let minZ = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  let maxZ = Number.NEGATIVE_INFINITY;

  for (const a of sourceAtoms) {
    if (a.x < minX) minX = a.x;
    if (a.y < minY) minY = a.y;
    if (a.z < minZ) minZ = a.z;
    if (a.x > maxX) maxX = a.x;
    if (a.y > maxY) maxY = a.y;
    if (a.z > maxZ) maxZ = a.z;
  }

  minX -= padding;
  minY -= padding;
  minZ -= padding;
  maxX += padding;
  maxY += padding;
  maxZ += padding;

  const spanX = maxX - minX;
  const spanY = maxY - minY;
  const spanZ = maxZ - minZ;
  const maxSpan = Math.max(spanX, spanY, spanZ, 8.0);

  const targetGrid = mode === 'pocket_hologram' ? 34 : 38;
  const step = maxSpan / targetGrid;

  const nx = Math.max(8, Math.min(44, Math.ceil(spanX / step) + 1));
  const ny = Math.max(8, Math.min(44, Math.ceil(spanY / step) + 1));
  const nz = Math.max(8, Math.min(44, Math.ceil(spanZ / step) + 1));

  const totalVoxels = nx * ny * nz;
  const density = new Float32Array(totalVoxels);
  const propAccum = new Float32Array(totalVoxels);

  const isCoarse = sourceAtoms.length < model.residues.length * 3 && mode !== 'pocket_hologram';
  const sigma = isCoarse ? 2.25 : 1.55;
  const invTwoSigmaSq = 1.0 / (2.0 * sigma * sigma);
  const cutoffRadius = sigma * 2.55;
  const cutoffSq = cutoffRadius * cutoffRadius;
  const isoLevel = isCoarse ? 0.34 : 0.42;

  const strideY = nx;
  const strideZ = nx * ny;

  const tempColor = new THREE.Color();

  // Splat Gaussian kernels onto 3D scalar grid
  for (let idx = 0; idx < sourceAtoms.length; idx++) {
    const atom = sourceAtoms[idx];
    const gx0 = Math.max(0, Math.floor((atom.x - cutoffRadius - minX) / step));
    const gx1 = Math.min(nx - 1, Math.ceil((atom.x + cutoffRadius - minX) / step));
    const gy0 = Math.max(0, Math.floor((atom.y - cutoffRadius - minY) / step));
    const gy1 = Math.min(ny - 1, Math.ceil((atom.y + cutoffRadius - minY) / step));
    const gz0 = Math.max(0, Math.floor((atom.z - cutoffRadius - minZ) / step));
    const gz1 = Math.min(nz - 1, Math.ceil((atom.z + cutoffRadius - minZ) / step));

    const scalarProp =
      mode === 'full_plddt'
        ? atom.bFactor
        : mode === 'full_electrostatic'
          ? electrostaticChargeWeight(atom)
          : atom.residueIndex >= 0
            ? model.residues[atom.residueIndex].hydrophobicity
            : 0;

    for (let kz = gz0; kz <= gz1; kz++) {
      const wz = minZ + kz * step - atom.z;
      const wz2 = wz * wz;
      if (wz2 > cutoffSq) continue;

      for (let ky = gy0; ky <= gy1; ky++) {
        const wy = minY + ky * step - atom.y;
        const wyz2 = wz2 + wy * wy;
        if (wyz2 > cutoffSq) continue;

        const baseIdx = kz * strideZ + ky * strideY;
        for (let kx = gx0; kx <= gx1; kx++) {
          const wx = minX + kx * step - atom.x;
          const d2 = wyz2 + wx * wx;
          if (d2 > cutoffSq) continue;

          const w = Math.exp(-d2 * invTwoSigmaSq);
          const vIdx = baseIdx + kx;
          density[vIdx] += w;
          propAccum[vIdx] += w * scalarProp;
        }
      }
    }
  }

  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];

  const sampleGradient = (ix: number, iy: number, iz: number): [number, number, number] => {
    const xm = Math.max(0, ix - 1);
    const xp = Math.min(nx - 1, ix + 1);
    const ym = Math.max(0, iy - 1);
    const yp = Math.min(ny - 1, iy + 1);
    const zm = Math.max(0, iz - 1);
    const zp = Math.min(nz - 1, iz + 1);

    // Outward normal points toward decreasing density (-∇ρ)
    const gx = density[iz * strideZ + iy * strideY + xm] - density[iz * strideZ + iy * strideY + xp];
    const gy = density[iz * strideZ + ym * strideY + ix] - density[iz * strideZ + yp * strideY + ix];
    const gz = density[zm * strideZ + iy * strideY + ix] - density[zp * strideZ + iy * strideY + ix];
    const len = Math.sqrt(gx * gx + gy * gy + gz * gz) || 1;
    return [gx / len, gy / len, gz / len];
  };

  const mapPropToColor = (propVal: number): [number, number, number] => {
    if (mode === 'full_plddt') {
      tempColor.setHex(getPlddtColorHex(propVal));
      return [tempColor.r, tempColor.g, tempColor.b];
    }
    if (mode === 'full_electrostatic') {
      // Negative = crimson/coral, Neutral = ice white/slate, Positive = royal sapphire/cyan
      const clamped = Math.max(-0.65, Math.min(0.65, propVal)) / 0.65;
      if (clamped < 0) {
        const t = -clamped;
        return [0.85 + 0.15 * t, 0.88 * (1 - 0.68 * t), 0.94 * (1 - 0.72 * t)];
      }
      const t = clamped;
      return [0.85 * (1 - 0.75 * t), 0.88 * (1 - 0.25 * t), 0.94 + 0.06 * t];
    }
    // Pocket hologram: cyan-emerald polar rim <-> warm amber hydrophobic basin
    const norm = Math.max(-4.5, Math.min(4.5, propVal)) / 4.5;
    if (norm >= 0) {
      return [0.16 + 0.78 * norm, 0.78 - 0.12 * norm, 0.92 - 0.65 * norm];
    }
    const t = -norm;
    return [0.16 * (1 - 0.4 * t), 0.78 + 0.14 * t, 0.92 + 0.08 * t];
  };

  // Pre-allocate corner arrays per voxel
  const cornerVal = new Float32Array(8);
  const cornerProp = new Float32Array(8);
  const cornerPos: Array<[number, number, number]> = new Array(8);
  const cornerNorm: Array<[number, number, number]> = new Array(8);

  const interpVertex = (a: number, b: number) => {
    const va = cornerVal[a];
    const vb = cornerVal[b];
    const denom = vb - va;
    const t = Math.abs(denom) > 1e-6 ? Math.max(0, Math.min(1, (isoLevel - va) / denom)) : 0.5;

    const px = cornerPos[a][0] + t * (cornerPos[b][0] - cornerPos[a][0]);
    const py = cornerPos[a][1] + t * (cornerPos[b][1] - cornerPos[a][1]);
    const pz = cornerPos[a][2] + t * (cornerPos[b][2] - cornerPos[a][2]);

    const nxVal = cornerNorm[a][0] + t * (cornerNorm[b][0] - cornerNorm[a][0]);
    const nyVal = cornerNorm[a][1] + t * (cornerNorm[b][1] - cornerNorm[a][1]);
    const nzVal = cornerNorm[a][2] + t * (cornerNorm[b][2] - cornerNorm[a][2]);
    const nLen = Math.sqrt(nxVal * nxVal + nyVal * nyVal + nzVal * nzVal) || 1;

    const pVal = cornerProp[a] + t * (cornerProp[b] - cornerProp[a]);
    const [cr, cg, cb] = mapPropToColor(pVal);

    return {
      p: [px, py, pz] as [number, number, number],
      n: [nxVal / nLen, nyVal / nLen, nzVal / nLen] as [number, number, number],
      c: [cr, cg, cb] as [number, number, number],
    };
  };

  const emitTri = (
    v1: ReturnType<typeof interpVertex>,
    v2: ReturnType<typeof interpVertex>,
    v3: ReturnType<typeof interpVertex>,
  ) => {
    // Ensure triangle winding matches analytical outward normal
    const e1x = v2.p[0] - v1.p[0];
    const e1y = v2.p[1] - v1.p[1];
    const e1z = v2.p[2] - v1.p[2];
    const e2x = v3.p[0] - v1.p[0];
    const e2y = v3.p[1] - v1.p[1];
    const e2z = v3.p[2] - v1.p[2];
    const cx = e1y * e2z - e1z * e2y;
    const cy = e1z * e2x - e1x * e2z;
    const cz = e1x * e2y - e1y * e2x;
    const dot = cx * v1.n[0] + cy * v1.n[1] + cz * v1.n[2];

    const seq = dot >= 0 ? [v1, v2, v3] : [v1, v3, v2];
    for (const v of seq) {
      positions.push(v.p[0], v.p[1], v.p[2]);
      normals.push(v.n[0], v.n[1], v.n[2]);
      colors.push(v.c[0], v.c[1], v.c[2]);
    }
  };

  for (let kz = 0; kz < nz - 1; kz++) {
    for (let ky = 0; ky < ny - 1; ky++) {
      for (let kx = 0; kx < nx - 1; kx++) {
        let minC = Number.POSITIVE_INFINITY;
        let maxC = Number.NEGATIVE_INFINITY;

        for (let c = 0; c < 8; c++) {
          const [dx, dy, dz] = CUBE_CORNERS[c];
          const vIdx = (kz + dz) * strideZ + (ky + dy) * strideY + (kx + dx);
          const val = density[vIdx];
          cornerVal[c] = val;
          if (val < minC) minC = val;
          if (val > maxC) maxC = val;
        }

        if (maxC < isoLevel || minC >= isoLevel) continue;

        for (let c = 0; c < 8; c++) {
          const [dx, dy, dz] = CUBE_CORNERS[c];
          const ix = kx + dx;
          const iy = ky + dy;
          const iz = kz + dz;
          const vIdx = iz * strideZ + iy * strideY + ix;
          const val = cornerVal[c];
          cornerProp[c] = val > 1e-5 ? propAccum[vIdx] / val : 0;
          cornerPos[c] = [minX + ix * step, minY + iy * step, minZ + iz * step];
          cornerNorm[c] = sampleGradient(ix, iy, iz);
        }

        for (let t = 0; t < 6; t++) {
          const tet = KUHN_TETRAHEDRA[t];
          const inside: number[] = [];
          const outside: number[] = [];
          for (let k = 0; k < 4; k++) {
            const idx = tet[k];
            if (cornerVal[idx] >= isoLevel) inside.push(idx);
            else outside.push(idx);
          }

          if (inside.length === 0 || inside.length === 4) continue;

          if (inside.length === 1) {
            const i0 = inside[0];
            emitTri(
              interpVertex(i0, outside[0]),
              interpVertex(i0, outside[1]),
              interpVertex(i0, outside[2]),
            );
          } else if (inside.length === 3) {
            const o0 = outside[0];
            emitTri(
              interpVertex(o0, inside[0]),
              interpVertex(o0, inside[1]),
              interpVertex(o0, inside[2]),
            );
          } else if (inside.length === 2) {
            const [i0, i1] = inside;
            const [o0, o1] = outside;
            const a = interpVertex(i0, o0);
            const b = interpVertex(i0, o1);
            const c = interpVertex(i1, o1);
            const d = interpVertex(i1, o0);
            emitTri(a, b, c);
            emitTri(a, c, d);
          }
        }
      }
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeBoundingSphere();
  return geometry;
}
