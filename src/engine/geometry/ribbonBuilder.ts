import * as THREE from 'three';
import type { ResidueRecord, SecondaryStructureType, StructureModel } from '../../types/molecular';
import type { ColorScheme } from '../../types/odyssey';
import { resolveResidueColor } from './colorPalettes';

export interface RibbonMeshBundle {
  geometry: THREE.BufferGeometry;
  triangleToResidueIndex: Int32Array;
}

/**
 * Builds a high-precision extruded 3D cartoon ribbon geometry across all chains of a StructureModel.
 * - Smooth Catmull-Rom spline along Cα coordinates (split cleanly across chain breaks > 4.6 Å)
 * - Peptide-plane orientation guided by Cα -> Carbonyl O vectors with parallel-transport smoothing
 * - Distinct profiles: plump elliptical α-helices, wide flat β-strands with flared directional arrowheads,
 *   and sleek cylindrical coil tubes
 * - Embeds GPU attributes (`aResidueSeq`, `aPlddt`, `aPocketFlag`) for custom GLSL pulse & thermal shaders
 */
export function buildCartoonRibbonGeometry(
  model: StructureModel,
  scheme: ColorScheme,
  tubeOnly = false,
): RibbonMeshBundle {
  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  const attrResSeq: number[] = [];
  const attrPlddt: number[] = [];
  const attrPocket: number[] = [];
  const indices: number[] = [];
  const triResidues: number[] = [];

  const SUBDIV = model.residues.length > 900 ? 4 : 6;
  const RADIAL_SEGMENTS = model.residues.length > 900 ? 6 : 8;

  // Split chains into contiguous polypeptide segments (break if Cα-Cα > 4.8 Å)
  const segments: ResidueRecord[][] = [];
  for (const chain of model.chains) {
    let current: ResidueRecord[] = [];
    for (const rIdx of chain.residueIndices) {
      const res = model.residues[rIdx];
      if (res.caAtomIndex < 0) continue;
      if (current.length > 0) {
        const prevAtom = model.atoms[current[current.length - 1].caAtomIndex];
        const currAtom = model.atoms[res.caAtomIndex];
        const d2 =
          (currAtom.x - prevAtom.x) ** 2 +
          (currAtom.y - prevAtom.y) ** 2 +
          (currAtom.z - prevAtom.z) ** 2;
        if (d2 > 5.2 * 5.2) {
          if (current.length >= 2) segments.push(current);
          current = [];
        }
      }
      current.push(res);
    }
    if (current.length >= 2) segments.push(current);
  }

  const tmpColorA = new THREE.Color();
  const tmpColorB = new THREE.Color();
  const tmpColor = new THREE.Color();

  for (const seg of segments) {
    const controlPts = seg.map((r) => {
      const a = model.atoms[r.caAtomIndex];
      return new THREE.Vector3(a.x, a.y, a.z);
    });

    // Peptide-plane guide vectors (Cα -> O, or local curvature binormal fallback)
    const guideNormals: THREE.Vector3[] = seg.map((r, i) => {
      const ca = controlPts[i];
      if (r.oAtomIndex >= 0) {
        const o = model.atoms[r.oAtomIndex];
        const v = new THREE.Vector3(o.x - ca.x, o.y - ca.y, o.z - ca.z);
        if (v.lengthSq() > 0.05) return v.normalize();
      }
      if (i > 0 && i < seg.length - 1) {
        const prev = controlPts[i - 1];
        const next = controlPts[i + 1];
        const bisector = new THREE.Vector3().addVectors(prev, next).multiplyScalar(0.5).sub(ca);
        if (bisector.lengthSq() > 0.02) return bisector.normalize();
      }
      return new THREE.Vector3(0, 1, 0);
    });

    // Prevent 180° flips between consecutive peptide planes (especially in β-strands where C=O alternates!)
    for (let i = 1; i < guideNormals.length; i++) {
      if (guideNormals[i].dot(guideNormals[i - 1]) < 0) {
        guideNormals[i].negate();
      }
    }
    // Smooth guide vectors with a 3-point kernel for twist-free ribbons
    const smoothedGuides = guideNormals.map((g, i) => {
      const acc = g.clone().multiplyScalar(2);
      if (i > 0) acc.add(guideNormals[i - 1]);
      if (i < guideNormals.length - 1) acc.add(guideNormals[i + 1]);
      return acc.lengthSq() > 1e-5 ? acc.normalize() : new THREE.Vector3(0, 1, 0);
    });

    const curve = new THREE.CatmullRomCurve3(controlPts, false, 'centripetal', 0.5);
    const totalSamples = (seg.length - 1) * SUBDIV;
    const baseVertexOffset = positions.length / 3;

    let prevBinormal = new THREE.Vector3(0, 1, 0);

    for (let s = 0; s <= totalSamples; s++) {
      const u = s / totalSamples;
      const floatIdx = u * (seg.length - 1);
      const idx0 = Math.min(seg.length - 1, Math.floor(floatIdx));
      const idx1 = Math.min(seg.length - 1, idx0 + 1);
      const frac = floatIdx - idx0;

      const res0 = seg[idx0];
      const res1 = seg[idx1];
      const nearestRes = frac < 0.5 ? res0 : res1;

      const pt = curve.getPoint(u);
      const tangent = curve.getTangent(u).normalize();

      const guide = new THREE.Vector3()
        .lerpVectors(smoothedGuides[idx0], smoothedGuides[idx1], frac)
        .normalize();

      // Project guide perpendicular to tangent to obtain ribbon width axis (binormal)
      let binormal = guide.clone().addScaledVector(tangent, -guide.dot(tangent));
      if (binormal.lengthSq() < 1e-4) {
        binormal = prevBinormal.clone().addScaledVector(tangent, -prevBinormal.dot(tangent));
        if (binormal.lengthSq() < 1e-4) {
          binormal.set(0, 1, 0).cross(tangent);
          if (binormal.lengthSq() < 1e-4) binormal.set(1, 0, 0).cross(tangent);
        }
      }
      binormal.normalize();
      if (s > 0 && binormal.dot(prevBinormal) < 0) {
        binormal.negate();
      }
      prevBinormal.copy(binormal);

      const normal = new THREE.Vector3().crossVectors(tangent, binormal).normalize();

      // Cross-section dimensions (halfWidth along binormal, halfThickness along normal)
      const { halfW, halfH } = computeRibbonDimensions(seg, idx0, frac, tubeOnly);

      resolveResidueColor(res0, model, scheme, tmpColorA);
      resolveResidueColor(res1, model, scheme, tmpColorB);
      tmpColor.copy(tmpColorA).lerp(tmpColorB, frac);

      const interpPlddt = res0.plddt + (res1.plddt - res0.plddt) * frac;
      const interpResSeq = res0.resSeq + (res1.resSeq - res0.resSeq) * frac;
      const pocketVal = res0.isPocket || res1.isPocket ? 1.0 : 0.0;

      for (let r = 0; r < RADIAL_SEGMENTS; r++) {
        const angle = (r / RADIAL_SEGMENTS) * Math.PI * 2;
        const cosA = Math.cos(angle);
        const sinA = Math.sin(angle);

        const vx = pt.x + binormal.x * (cosA * halfW) + normal.x * (sinA * halfH);
        const vy = pt.y + binormal.y * (cosA * halfW) + normal.y * (sinA * halfH);
        const vz = pt.z + binormal.z * (cosA * halfW) + normal.z * (sinA * halfH);

        // Elliptical outward normal: (cosA / halfW) * binormal + (sinA / halfH) * normal
        const nxRaw = binormal.x * (cosA / halfW) + normal.x * (sinA / halfH);
        const nyRaw = binormal.y * (cosA / halfW) + normal.y * (sinA / halfH);
        const nzRaw = binormal.z * (cosA / halfW) + normal.z * (sinA / halfH);
        const nLen = Math.sqrt(nxRaw * nxRaw + nyRaw * nyRaw + nzRaw * nzRaw) || 1;

        positions.push(vx, vy, vz);
        normals.push(nxRaw / nLen, nyRaw / nLen, nzRaw / nLen);
        colors.push(tmpColor.r, tmpColor.g, tmpColor.b);
        attrResSeq.push(interpResSeq);
        attrPlddt.push(interpPlddt);
        attrPocket.push(pocketVal);
      }

      if (s < totalSamples) {
        const ringCurr = baseVertexOffset + s * RADIAL_SEGMENTS;
        const ringNext = baseVertexOffset + (s + 1) * RADIAL_SEGMENTS;

        for (let r = 0; r < RADIAL_SEGMENTS; r++) {
          const rNext = (r + 1) % RADIAL_SEGMENTS;
          const a = ringCurr + r;
          const b = ringNext + r;
          const c = ringNext + rNext;
          const d = ringCurr + rNext;

          indices.push(a, b, c);
          triResidues.push(nearestRes.index);

          indices.push(a, c, d);
          triResidues.push(nearestRes.index);
        }
      }
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('aResidueSeq', new THREE.Float32BufferAttribute(attrResSeq, 1));
  geometry.setAttribute('aPlddt', new THREE.Float32BufferAttribute(attrPlddt, 1));
  geometry.setAttribute('aPocketFlag', new THREE.Float32BufferAttribute(attrPocket, 1));
  geometry.setIndex(indices);
  geometry.computeBoundingSphere();

  return {
    geometry,
    triangleToResidueIndex: new Int32Array(triResidues),
  };
}

function profileForSS(ss: SecondaryStructureType, tubeOnly: boolean): { w: number; h: number } {
  if (tubeOnly) return { w: 0.34, h: 0.34 };
  if (ss === 'helix') return { w: 1.12, h: 0.28 };
  if (ss === 'sheet') return { w: 1.32, h: 0.22 };
  return { w: 0.3, h: 0.3 };
}

function computeRibbonDimensions(
  seg: ResidueRecord[],
  idx0: number,
  frac: number,
  tubeOnly: boolean,
): { halfW: number; halfH: number } {
  const idx1 = Math.min(seg.length - 1, idx0 + 1);
  const res0 = seg[idx0];
  const res1 = seg[idx1];

  // Detect C-terminal end of a β-strand to flare into a directional arrowhead!
  if (!tubeOnly && res0.secondaryStructure === 'sheet') {
    const isStrandEnd = idx1 === seg.length - 1 || res1.secondaryStructure !== 'sheet';
    if (isStrandEnd) {
      const arrowWidth = 2.05 * (1.0 - frac * 0.84);
      return { halfW: Math.max(0.32, arrowWidth), halfH: 0.24 };
    }
  }

  const p0 = profileForSS(res0.secondaryStructure, tubeOnly);
  const p1 = profileForSS(res1.secondaryStructure, tubeOnly);
  return {
    halfW: p0.w + (p1.w - p0.w) * frac,
    halfH: p0.h + (p1.h - p0.h) * frac,
  };
}
