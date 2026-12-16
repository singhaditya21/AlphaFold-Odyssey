import * as THREE from 'three';
import type { StructureModel } from '../../types/molecular';
import type { ColorScheme } from '../../types/odyssey';
import { VDW_RADII } from '../parsers/aminoAcids';
import { resolveAtomColor } from './colorPalettes';

export interface InstancedAtomBundle {
  group: THREE.Group;
  atomMesh: THREE.InstancedMesh | null;
  instanceToAtomIndex: Int32Array;
}

const UP_AXIS = new THREE.Vector3(0, 1, 0);

/**
 * Creates GPU-instanced spheres and bond cylinders for:
 * - Full polymer ball-and-stick or spacefill (van der Waals) representations
 * - Pocket sidechain focus (active-site residues rendered as crisp atomic sticks around the drug)
 * - Bound drug ligands & metal/cofactor ions (luminous golden-carbon ball-and-stick)
 */
export function buildInstancedAtomsAndBonds(options: {
  model: StructureModel;
  scheme: ColorScheme;
  mode: 'ball_and_stick' | 'spacefill' | 'pocket_sidechains' | 'ligands_only';
  materialParams?: THREE.MeshStandardMaterialParameters;
}): InstancedAtomBundle {
  const { model, scheme, mode } = options;
  const group = new THREE.Group();

  const selectedAtomIndices: number[] = [];
  const selectedAtomSet = new Set<number>();
  const isLigandFlag: boolean[] = [];

  if (mode === 'ligands_only') {
    for (const lig of model.ligands) {
      for (const aIdx of lig.atomIndices) {
        selectedAtomIndices.push(aIdx);
        selectedAtomSet.add(aIdx);
        isLigandFlag.push(true);
      }
    }
  } else if (mode === 'pocket_sidechains') {
    for (const rIdx of model.pocketResidueIndices) {
      const res = model.residues[rIdx];
      for (const aIdx of res.atomIndices) {
        selectedAtomIndices.push(aIdx);
        selectedAtomSet.add(aIdx);
        isLigandFlag.push(false);
      }
    }
  } else {
    // Full polymer atoms
    for (let i = 0; i < model.atoms.length; i++) {
      if (!model.atoms[i].isHet) {
        selectedAtomIndices.push(i);
        selectedAtomSet.add(i);
        isLigandFlag.push(false);
      }
    }
  }

  if (selectedAtomIndices.length === 0) {
    return { group, atomMesh: null, instanceToAtomIndex: new Int32Array(0) };
  }

  const sphereDetail = selectedAtomIndices.length > 4000 ? 10 : 16;
  const sphereGeo = new THREE.SphereGeometry(1, sphereDetail, sphereDetail);
  const atomMat = new THREE.MeshStandardMaterial({
    roughness: mode === 'ligands_only' ? 0.22 : 0.34,
    metalness: mode === 'ligands_only' ? 0.18 : 0.08,
    emissive: mode === 'ligands_only' ? new THREE.Color(0x1e1b08) : new THREE.Color(0x000000),
    ...options.materialParams,
  });

  const atomMesh = new THREE.InstancedMesh(sphereGeo, atomMat, selectedAtomIndices.length);
  atomMesh.instanceMatrix.setUsage(THREE.StaticDrawUsage);

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  const instanceToAtomIndex = new Int32Array(selectedAtomIndices.length);

  for (let i = 0; i < selectedAtomIndices.length; i++) {
    const aIdx = selectedAtomIndices[i];
    const atom = model.atoms[aIdx];
    const isLig = isLigandFlag[i];
    instanceToAtomIndex[i] = aIdx;

    const vdw = VDW_RADII[atom.element] ?? 1.65;
    let radius = 0.38;
    if (mode === 'spacefill') {
      radius = vdw * 0.92;
    } else if (mode === 'ligands_only') {
      radius = atom.isHet && ['ZN', 'MG', 'FE', 'CA', 'MN'].includes(atom.element) ? 0.85 : 0.44;
    } else if (mode === 'pocket_sidechains') {
      radius = 0.28;
    }

    dummy.position.set(atom.x, atom.y, atom.z);
    dummy.scale.setScalar(radius);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    atomMesh.setMatrixAt(i, dummy.matrix);

    resolveAtomColor(atom, model, scheme, isLig, color);
    atomMesh.setColorAt(i, color);
  }

  atomMesh.instanceMatrix.needsUpdate = true;
  if (atomMesh.instanceColor) atomMesh.instanceColor.needsUpdate = true;
  group.add(atomMesh);

  // Build instanced half-bond cylinders so each half takes its endpoint atom's exact color!
  if (mode !== 'spacefill') {
    const bondPairs: Array<[number, number, boolean]> = [];

    if (mode === 'ligands_only') {
      for (const lig of model.ligands) {
        for (const b of lig.bonds) {
          bondPairs.push([b.atomIndexA, b.atomIndexB, true]);
        }
      }
    } else {
      for (const [a, b] of model.polymerBonds) {
        if (selectedAtomSet.has(a) && selectedAtomSet.has(b)) {
          bondPairs.push([a, b, false]);
        }
      }
    }

    if (bondPairs.length > 0) {
      const cylRadial = bondPairs.length > 4000 ? 6 : 10;
      const cylGeo = new THREE.CylinderGeometry(1, 1, 1, cylRadial, 1, false);
      const cylMat = new THREE.MeshStandardMaterial({
        roughness: mode === 'ligands_only' ? 0.24 : 0.38,
        metalness: 0.1,
      });

      const halfCount = bondPairs.length * 2;
      const bondMesh = new THREE.InstancedMesh(cylGeo, cylMat, halfCount);

      const pA = new THREE.Vector3();
      const pB = new THREE.Vector3();
      const mid = new THREE.Vector3();
      const dir = new THREE.Vector3();
      const quat = new THREE.Quaternion();
      const scale = new THREE.Vector3();
      const mat4 = new THREE.Matrix4();

      const bondRadius = mode === 'ligands_only' ? 0.19 : mode === 'pocket_sidechains' ? 0.13 : 0.15;

      let inst = 0;
      for (const [idxA, idxB, isLig] of bondPairs) {
        const atomA = model.atoms[idxA];
        const atomB = model.atoms[idxB];
        pA.set(atomA.x, atomA.y, atomA.z);
        pB.set(atomB.x, atomB.y, atomB.z);
        mid.addVectors(pA, pB).multiplyScalar(0.5);

        dir.subVectors(pB, pA);
        const fullLen = dir.length();
        if (fullLen < 1e-4) continue;
        dir.divideScalar(fullLen);
        quat.setFromUnitVectors(UP_AXIS, dir);

        const halfLen = fullLen * 0.5;

        // First half: pA -> mid
        const center1 = new THREE.Vector3().addVectors(pA, mid).multiplyScalar(0.5);
        scale.set(bondRadius, halfLen, bondRadius);
        mat4.compose(center1, quat, scale);
        bondMesh.setMatrixAt(inst, mat4);
        resolveAtomColor(atomA, model, scheme, isLig, color);
        bondMesh.setColorAt(inst, color);
        inst++;

        // Second half: mid -> pB
        const center2 = new THREE.Vector3().addVectors(mid, pB).multiplyScalar(0.5);
        mat4.compose(center2, quat, scale);
        bondMesh.setMatrixAt(inst, mat4);
        resolveAtomColor(atomB, model, scheme, isLig, color);
        bondMesh.setColorAt(inst, color);
        inst++;
      }

      bondMesh.count = inst;
      bondMesh.instanceMatrix.needsUpdate = true;
      if (bondMesh.instanceColor) bondMesh.instanceColor.needsUpdate = true;
      group.add(bondMesh);
    }
  }

  return { group, atomMesh, instanceToAtomIndex };
}
