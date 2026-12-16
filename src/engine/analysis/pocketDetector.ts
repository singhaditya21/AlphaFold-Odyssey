import type {
  AtomRecord,
  LigandRecord,
  NonCovalentInteraction,
  NonCovalentInteractionType,
  ResidueRecord,
} from '../../types/molecular';

const AROMATIC_RESIDUES = new Set(['PHE', 'TYR', 'TRP', 'HIS']);
const NEGATIVE_ATOMS = new Set(['OD1', 'OD2', 'OE1', 'OE2']);
const POSITIVE_ATOMS = new Set(['NZ', 'NH1', 'NH2', 'NE', 'ND1', 'NE2']);
const METAL_ELEMENTS = new Set(['ZN', 'MG', 'FE', 'MN', 'CA', 'CU', 'CO', 'NI']);
const POLAR_ELEMENTS = new Set(['N', 'O', 'F']);
const HYDROPHOBIC_ELEMENTS = new Set(['C', 'S', 'CL', 'BR', 'I']);

function sqDist(a: AtomRecord, b: AtomRecord): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  const dz = a.z - b.z;
  return dx * dx + dy * dy + dz * dz;
}

/**
 * Identifies binding-pocket residues and classifies key non-covalent drug-target interactions.
 * When no bound ligand exists (e.g., apo AlphaFold monomer), estimates the primary deep surface
 * cleft using buried Cα neighbor density + concavity so pocket spotlight still highlights a functional cleft.
 */
export function detectPocketAndInteractions(
  atoms: AtomRecord[],
  residues: ResidueRecord[],
  ligands: LigandRecord[],
): {
  primaryLigandId: string | null;
  pocketResidueIndices: number[];
  interactions: NonCovalentInteraction[];
} {
  for (const res of residues) {
    res.isPocket = false;
    res.pocketDistance = Number.POSITIVE_INFINITY;
  }

  if (ligands.length === 0) {
    const apoPocket = estimateApoCleftResidues(atoms, residues);
    for (const idx of apoPocket) {
      residues[idx].isPocket = true;
      residues[idx].pocketDistance = 3.8;
    }
    return {
      primaryLigandId: null,
      pocketResidueIndices: apoPocket,
      interactions: [],
    };
  }

  // Choose primary ligand: prefer organic drug-like small molecule (largest heavy-atom count, non-ion)
  const sortedLigands = [...ligands].sort((a, b) => {
    if (a.isCofactorOrIon !== b.isCofactorOrIon) {
      return a.isCofactorOrIon ? 1 : -1;
    }
    return b.atomIndices.length - a.atomIndices.length;
  });

  const primaryLigand = sortedLigands[0];
  const ligHeavyAtoms = primaryLigand.atomIndices
    .map((idx) => ({ idx, atom: atoms[idx] }))
    .filter(({ atom }) => atom.element !== 'H');

  const pocketResidueIndices: number[] = [];
  const bestInteractionPerResidue = new Map<string, NonCovalentInteraction>();

  const POCKET_CUTOFF = 5.0;
  const POCKET_CUTOFF_SQ = POCKET_CUTOFF * POCKET_CUTOFF;

  for (const res of residues) {
    // Quick bounding sphere pre-filter against ligand center
    const dcx = res.center.x - primaryLigand.center.x;
    const dcy = res.center.y - primaryLigand.center.y;
    const dcz = res.center.z - primaryLigand.center.z;
    const maxReach = primaryLigand.radius + 11.5;
    if (dcx * dcx + dcy * dcy + dcz * dcz > maxReach * maxReach) {
      continue;
    }

    let minResDistSq = Number.POSITIVE_INFINITY;

    for (const pAtomIdx of res.atomIndices) {
      const pAtom = atoms[pAtomIdx];
      if (pAtom.element === 'H') continue;

      for (const { idx: lAtomIdx, atom: lAtom } of ligHeavyAtoms) {
        const d2 = sqDist(pAtom, lAtom);
        if (d2 < minResDistSq) {
          minResDistSq = d2;
        }
        if (d2 > 18.5) continue; // > 4.3 Å cannot form direct primary non-covalent contact

        const d = Math.sqrt(d2);
        const type = classifyInteraction(lAtom, pAtom, res.resName, d);
        if (!type) continue;

        const dedupKey = `${res.index}:${type}`;
        const existing = bestInteractionPerResidue.get(dedupKey);
        if (!existing || d < existing.distance) {
          bestInteractionPerResidue.set(dedupKey, {
            id: `${primaryLigand.compId}-${res.chainId}${res.resSeq}-${type}`,
            type,
            ligandCompId: primaryLigand.compId,
            ligandAtomIndex: lAtomIdx,
            ligandAtomName: lAtom.name,
            proteinAtomIndex: pAtomIdx,
            proteinAtomName: pAtom.name,
            residueIndex: res.index,
            residueLabel: `${res.resName} ${res.resSeq} (${res.chainId})`,
            distance: Number(d.toFixed(2)),
            from: { x: lAtom.x, y: lAtom.y, z: lAtom.z },
            to: { x: pAtom.x, y: pAtom.y, z: pAtom.z },
          });
        }
      }
    }

    if (minResDistSq <= POCKET_CUTOFF_SQ) {
      res.isPocket = true;
      res.pocketDistance = Number(Math.sqrt(minResDistSq).toFixed(2));
      pocketResidueIndices.push(res.index);
    }
  }

  const interactions = Array.from(bestInteractionPerResidue.values())
    .sort((a, b) => {
      const priority: Record<NonCovalentInteractionType, number> = {
        metal_coordination: 0,
        hydrogen_bond: 1,
        salt_bridge: 2,
        pi_stacking: 3,
        hydrophobic: 4,
      };
      return priority[a.type] - priority[b.type] || a.distance - b.distance;
    })
    .slice(0, 28);

  return {
    primaryLigandId: primaryLigand.id,
    pocketResidueIndices,
    interactions,
  };
}

function classifyInteraction(
  ligAtom: AtomRecord,
  protAtom: AtomRecord,
  resName: string,
  distance: number,
): NonCovalentInteractionType | null {
  if (distance < 1.65) {
    // Covalent link (e.g., Sotorasib Cys12 bond) — highlight as ultra-close polar/anchor interaction
    return 'hydrogen_bond';
  }

  if (
    (METAL_ELEMENTS.has(ligAtom.element) && ['N', 'O', 'S'].includes(protAtom.element)) ||
    (METAL_ELEMENTS.has(protAtom.element) && ['N', 'O', 'S'].includes(ligAtom.element))
  ) {
    if (distance <= 2.75) return 'metal_coordination';
  }

  // Salt bridge candidate
  if (
    distance <= 4.0 &&
    ((['N', 'O'].includes(ligAtom.element) &&
      (resName === 'ASP' || resName === 'GLU') &&
      NEGATIVE_ATOMS.has(protAtom.name)) ||
      (['O', 'N'].includes(ligAtom.element) &&
        (resName === 'LYS' || resName === 'ARG' || resName === 'HIS') &&
        POSITIVE_ATOMS.has(protAtom.name)))
  ) {
    if (distance > 3.45) return 'salt_bridge';
  }

  // Hydrogen bond
  if (POLAR_ELEMENTS.has(ligAtom.element) && POLAR_ELEMENTS.has(protAtom.element)) {
    if (distance >= 2.15 && distance <= 3.55) {
      return 'hydrogen_bond';
    }
  }

  // Aromatic π-stacking candidate
  if (
    AROMATIC_RESIDUES.has(resName) &&
    !['N', 'CA', 'C', 'O'].includes(protAtom.name) &&
    ['C', 'N'].includes(ligAtom.element) &&
    distance >= 3.35 &&
    distance <= 4.15
  ) {
    return 'pi_stacking';
  }

  // Hydrophobic contact
  if (
    HYDROPHOBIC_ELEMENTS.has(ligAtom.element) &&
    protAtom.element === 'C' &&
    !['CA', 'C'].includes(protAtom.name) &&
    distance >= 3.25 &&
    distance <= 4.05
  ) {
    return 'hydrophobic';
  }

  return null;
}

/**
 * Fast geometric cleft estimator for apo structures without a bound ligand:
 * Scores ordered residues (pLDDT >= 65) by high medium-range neighbor count (8-13 Å concavity shell)
 * balanced against moderate immediate steric crowding (< 5 Å), isolating the primary deep pocket.
 */
function estimateApoCleftResidues(atoms: AtomRecord[], residues: ResidueRecord[]): number[] {
  const ordered = residues.filter((r) => r.caAtomIndex >= 0 && r.plddt >= 60);
  if (ordered.length < 16) {
    return ordered.map((r) => r.index);
  }

  // Subsample if huge (>900 residues) for < 3ms execution
  const step = ordered.length > 800 ? 2 : 1;
  let bestSeed = ordered[0];
  let bestScore = -1;

  for (let i = 0; i < ordered.length; i += step) {
    const rA = ordered[i];
    const a = atoms[rA.caAtomIndex];
    let shellCount = 0;
    let tightCount = 0;

    for (let j = 0; j < ordered.length; j += step) {
      if (Math.abs(ordered[j].index - rA.index) <= 3) continue;
      const b = atoms[ordered[j].caAtomIndex];
      const dx = a.x - b.x;
      const dy = a.y - b.y;
      const dz = a.z - b.z;
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 < 36) tightCount++;
      else if (d2 <= 169) shellCount++;
    }

    // Concave pocket rim has many 6-13 Å surrounding walls without being completely buried in the core
    const score = tightCount >= 2 && tightCount <= 9 ? shellCount - Math.abs(tightCount - 5) * 1.8 : 0;
    if (score > bestScore) {
      bestScore = score;
      bestSeed = rA;
    }
  }

  const seedAtom = atoms[bestSeed.caAtomIndex];
  const pocketIndices: number[] = [];
  for (const res of ordered) {
    const ca = atoms[res.caAtomIndex];
    const dx = ca.x - seedAtom.x;
    const dy = ca.y - seedAtom.y;
    const dz = ca.z - seedAtom.z;
    if (dx * dx + dy * dy + dz * dz <= 11.0 * 11.0) {
      pocketIndices.push(res.index);
    }
  }
  return pocketIndices.slice(0, 26);
}
