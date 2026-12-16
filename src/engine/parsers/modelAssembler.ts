import type {
  AtomRecord,
  ChainRecord,
  LigandBond,
  LigandRecord,
  PlddtSummary,
  ResidueRecord,
  StructureModel,
  StructureSource,
} from '../../types/molecular';
import {
  COFACTOR_OR_METAL_CODES,
  COVALENT_RADII,
  KYTE_DOOLITTLE,
  SOLVENT_AND_BUFFER_CODES,
  THREE_TO_ONE_AA,
  isPolymerResidue,
} from './aminoAcids';
import { assignSecondaryStructure, type SecondaryStructureSpan } from './secondaryStructure';
import { detectPocketAndInteractions } from '../analysis/pocketDetector';

export interface RawParsedStructure {
  id: string;
  title: string;
  subtitle: string;
  source: StructureSource;
  uniprotId?: string;
  pdbId?: string;
  geneSymbol?: string;
  organism?: string;
  experimentalMethod?: string;
  resolution?: number | null;
  atoms: AtomRecord[];
  secondarySpans: SecondaryStructureSpan[];
}

export function assembleStructureModel(raw: RawParsedStructure): StructureModel {
  const polymerAtoms: AtomRecord[] = [];
  const hetGroups = new Map<string, AtomRecord[]>();

  // Partition polymer vs non-solvent hetero groups
  for (const atom of raw.atoms) {
    if (atom.element === 'H') continue; // Skip explicit hydrogens for uniform high-FPS rendering
    const resUpper = atom.resName.toUpperCase();
    if (!atom.isHet && isPolymerResidue(resUpper)) {
      polymerAtoms.push(atom);
    } else if (atom.isHet && isPolymerResidue(resUpper) && ['MSE', 'CSO', 'SEP', 'TPO', 'PTR'].includes(resUpper)) {
      // Modified amino acids inside polypeptide chain
      atom.isHet = false;
      polymerAtoms.push(atom);
    } else if (!SOLVENT_AND_BUFFER_CODES.has(resUpper)) {
      const key = `${resUpper}_${atom.chainId}_${atom.resSeq}_${atom.iCode}`;
      const list = hetGroups.get(key) ?? [];
      list.push(atom);
      hetGroups.set(key, list);
    }
  }

  // Re-index all retained atoms cleanly
  const allAtoms: AtomRecord[] = [];
  const residues: ResidueRecord[] = [];
  const residueKeyMap = new Map<string, ResidueRecord>();

  for (const atom of polymerAtoms) {
    const atomIdx = allAtoms.length;
    const resKey = `${atom.chainId}:${atom.resSeq}:${atom.iCode}`;
    let residue = residueKeyMap.get(resKey);

    if (!residue) {
      const resUpper = atom.resName.toUpperCase();
      residue = {
        index: residues.length,
        chainId: atom.chainId || 'A',
        resSeq: atom.resSeq,
        resName: resUpper,
        singleLetter: THREE_TO_ONE_AA[resUpper] ?? 'X',
        secondaryStructure: 'coil',
        plddt: atom.bFactor,
        hydrophobicity: KYTE_DOOLITTLE[resUpper] ?? 0,
        caAtomIndex: -1,
        oAtomIndex: -1,
        atomIndices: [],
        center: { x: atom.x, y: atom.y, z: atom.z },
        isPocket: false,
        pocketDistance: Number.POSITIVE_INFINITY,
      };
      residues.push(residue);
      residueKeyMap.set(resKey, residue);
    }

    atom.residueIndex = residue.index;
    allAtoms.push(atom);
    residue.atomIndices.push(atomIdx);

    if (atom.name === 'CA' || (atom.name === "C3'" && residue.caAtomIndex === -1)) {
      residue.caAtomIndex = atomIdx;
      residue.plddt = atom.bFactor;
    } else if (atom.name === 'O' || atom.name === 'O2') {
      residue.oAtomIndex = atomIdx;
    }
  }

  // Finalize residue centers & fallback CA index
  for (const res of residues) {
    if (res.caAtomIndex === -1 && res.atomIndices.length > 0) {
      res.caAtomIndex = res.atomIndices[0];
    }
    let sx = 0;
    let sy = 0;
    let sz = 0;
    for (const idx of res.atomIndices) {
      sx += allAtoms[idx].x;
      sy += allAtoms[idx].y;
      sz += allAtoms[idx].z;
    }
    const count = Math.max(1, res.atomIndices.length);
    res.center = { x: sx / count, y: sy / count, z: sz / count };
  }

  // Build chains
  const chainMap = new Map<string, number[]>();
  for (const res of residues) {
    const list = chainMap.get(res.chainId) ?? [];
    list.push(res.index);
    chainMap.set(res.chainId, list);
  }

  const chains: ChainRecord[] = [];
  for (const [chainId, resIndices] of chainMap.entries()) {
    const seq = resIndices.map((idx) => residues[idx].singleLetter).join('');
    const meanPlddt =
      resIndices.reduce((acc, idx) => acc + residues[idx].plddt, 0) / Math.max(1, resIndices.length);
    chains.push({
      id: chainId,
      residueIndices: resIndices,
      sequence: seq,
      meanPlddt: Number(meanPlddt.toFixed(1)),
    });
  }

  // Build ligands and intra-ligand covalent bonds
  const ligands: LigandRecord[] = [];
  for (const [, groupAtoms] of hetGroups.entries()) {
    const compId = groupAtoms[0].resName.toUpperCase();
    const isCofactorOrIon = COFACTOR_OR_METAL_CODES.has(compId) || groupAtoms.length <= 3;
    // Skip tiny non-biological crystallization scraps of 2-3 atoms that aren't recognized metals/cofactors
    if (groupAtoms.length < 4 && !COFACTOR_OR_METAL_CODES.has(compId)) {
      continue;
    }

    const atomIndices: number[] = [];
    let cx = 0;
    let cy = 0;
    let cz = 0;

    for (const atom of groupAtoms) {
      atom.residueIndex = -1;
      const idx = allAtoms.length;
      allAtoms.push(atom);
      atomIndices.push(idx);
      cx += atom.x;
      cy += atom.y;
      cz += atom.z;
    }

    const n = atomIndices.length;
    const center = { x: cx / n, y: cy / n, z: cz / n };
    let maxR2 = 1.5;
    for (const idx of atomIndices) {
      const a = allAtoms[idx];
      const d2 = (a.x - center.x) ** 2 + (a.y - center.y) ** 2 + (a.z - center.z) ** 2;
      if (d2 > maxR2) maxR2 = d2;
    }

    const bonds: LigandBond[] = [];
    for (let i = 0; i < n; i++) {
      const idxA = atomIndices[i];
      const a = allAtoms[idxA];
      const rA = COVALENT_RADII[a.element] ?? 0.77;
      for (let j = i + 1; j < n; j++) {
        const idxB = atomIndices[j];
        const b = allAtoms[idxB];
        const rB = COVALENT_RADII[b.element] ?? 0.77;
        const maxBond = rA + rB + 0.42;
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        const dz = a.z - b.z;
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 >= 0.36 && d2 <= maxBond * maxBond) {
          const d = Math.sqrt(d2);
          const order: 1 | 2 | 3 = d < (rA + rB) * 0.89 ? 2 : 1;
          bonds.push({ atomIndexA: idxA, atomIndexB: idxB, order });
        }
      }
    }

    ligands.push({
      id: `${compId}_${groupAtoms[0].chainId}_${groupAtoms[0].resSeq}`,
      compId,
      chainId: groupAtoms[0].chainId || 'A',
      resSeq: groupAtoms[0].resSeq,
      atomIndices,
      bonds,
      center,
      radius: Number(Math.sqrt(maxR2).toFixed(2)),
      isCofactorOrIon,
    });
  }

  // Build intra-residue + peptide covalent bonds for polymer ball-and-stick mode
  const polymerBonds: Array<[number, number]> = [];
  for (let rIdx = 0; rIdx < residues.length; rIdx++) {
    const res = residues[rIdx];
    const ids = res.atomIndices;
    let cAtomIdx = -1;

    for (let i = 0; i < ids.length; i++) {
      const aIdx = ids[i];
      const a = allAtoms[aIdx];
      if (a.name === 'C') cAtomIdx = aIdx;
      const rA = COVALENT_RADII[a.element] ?? 0.77;

      for (let j = i + 1; j < ids.length; j++) {
        const bIdx = ids[j];
        const b = allAtoms[bIdx];
        const rB = COVALENT_RADII[b.element] ?? 0.77;
        const cutoff = rA + rB + 0.38;
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        const dz = a.z - b.z;
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 >= 0.4 && d2 <= cutoff * cutoff) {
          polymerBonds.push([aIdx, bIdx]);
        }
      }
    }

    // Peptide bond C(i) -> N(i+1) on same chain
    if (cAtomIdx >= 0 && rIdx + 1 < residues.length && residues[rIdx + 1].chainId === res.chainId) {
      const nextRes = residues[rIdx + 1];
      const nAtomIdx = nextRes.atomIndices.find((id) => allAtoms[id].name === 'N') ?? -1;
      if (nAtomIdx >= 0) {
        const c = allAtoms[cAtomIdx];
        const n = allAtoms[nAtomIdx];
        const d2 = (c.x - n.x) ** 2 + (c.y - n.y) ** 2 + (c.z - n.z) ** 2;
        if (d2 <= 4.2) {
          polymerBonds.push([cAtomIdx, nAtomIdx]);
        }
      }
    }
  }

  // Secondary structure assignment
  assignSecondaryStructure(residues, allAtoms, raw.secondarySpans);
  const secondaryStructureCounts = { helix: 0, sheet: 0, coil: 0 };
  for (const res of residues) {
    secondaryStructureCounts[res.secondaryStructure]++;
  }

  // Pocket & non-covalent interaction detection
  const { primaryLigandId, pocketResidueIndices, interactions } = detectPocketAndInteractions(
    allAtoms,
    residues,
    ligands,
  );

  // Bounding sphere
  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let minZ = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  let maxZ = Number.NEGATIVE_INFINITY;

  for (const a of allAtoms) {
    if (a.x < minX) minX = a.x;
    if (a.y < minY) minY = a.y;
    if (a.z < minZ) minZ = a.z;
    if (a.x > maxX) maxX = a.x;
    if (a.y > maxY) maxY = a.y;
    if (a.z > maxZ) maxZ = a.z;
  }

  const center =
    allAtoms.length > 0
      ? { x: (minX + maxX) / 2, y: (minY + maxY) / 2, z: (minZ + maxZ) / 2 }
      : { x: 0, y: 0, z: 0 };

  let maxRadSq = 100;
  for (const a of allAtoms) {
    const d2 = (a.x - center.x) ** 2 + (a.y - center.y) ** 2 + (a.z - center.z) ** 2;
    if (d2 > maxRadSq) maxRadSq = d2;
  }

  const plddtSummary = summarizeConfidence(residues, raw.source);

  return {
    id: raw.id,
    title: raw.title,
    subtitle: raw.subtitle,
    source: raw.source,
    uniprotId: raw.uniprotId,
    pdbId: raw.pdbId,
    geneSymbol: raw.geneSymbol,
    organism: raw.organism,
    experimentalMethod: raw.experimentalMethod,
    resolution: raw.resolution,
    atoms: allAtoms,
    polymerBonds,
    residues,
    chains,
    ligands,
    primaryLigandId,
    interactions,
    pocketResidueIndices,
    center,
    boundingRadius: Number(Math.sqrt(maxRadSq).toFixed(2)),
    plddtSummary,
    secondaryStructureCounts,
  };
}

export function summarizeConfidence(residues: ResidueRecord[], source: StructureSource): PlddtSummary {
  if (residues.length === 0) {
    return {
      meanPlddt: 0,
      veryHighFraction: 0,
      confidentFraction: 0,
      lowFraction: 0,
      veryLowFraction: 0,
      conclusion: 'No polymer residues detected.',
      isDisorderedWarning: false,
    };
  }

  let sum = 0;
  let vh = 0;
  let conf = 0;
  let low = 0;
  let vlow = 0;

  for (const r of residues) {
    const val = r.plddt;
    sum += val;
    if (val >= 90) vh++;
    else if (val >= 70) conf++;
    else if (val >= 50) low++;
    else vlow++;
  }

  const n = residues.length;
  const meanPlddt = Number((sum / n).toFixed(1));
  const veryHighFraction = Number((vh / n).toFixed(3));
  const confidentFraction = Number((conf / n).toFixed(3));
  const lowFraction = Number((low / n).toFixed(3));
  const veryLowFraction = Number((vlow / n).toFixed(3));

  if (source === 'pdb') {
    return {
      meanPlddt,
      veryHighFraction,
      confidentFraction,
      lowFraction,
      veryLowFraction,
      conclusion: `Experimental structure (mean crystallographic B-factor ${meanPlddt} Å²; lower B-factor indicates tighter atomic order).`,
      isDisorderedWarning: false,
    };
  }

  const confTotal = veryHighFraction + confidentFraction;
  let conclusion = '';
  let isDisorderedWarning = false;

  if (confTotal >= 0.7) {
    if (veryLowFraction >= 0.15) {
      conclusion =
        'Mostly high-confidence ordered fold accompanied by notable intrinsically disordered segments (pLDDT < 50).';
      isDisorderedWarning = veryLowFraction >= 0.2;
    } else {
      conclusion = 'Confidently predicted, globally well-ordered 3D fold suitable for pocket & docking analysis.';
    }
  } else if (confTotal >= 0.4) {
    if (veryLowFraction >= 0.2) {
      conclusion =
        'Modular mixture of ordered domains and significant intrinsically disordered regions—restrict docking to high-pLDDT domains.';
      isDisorderedWarning = true;
    } else {
      conclusion = 'Moderate overall prediction confidence with flexible surface loops.';
    }
  } else {
    conclusion =
      'Predominantly low pLDDT (< 50), indicating extensive intrinsic disorder; avoid whole-protein rigid docking.';
    isDisorderedWarning = true;
  }

  return {
    meanPlddt,
    veryHighFraction,
    confidentFraction,
    lowFraction,
    veryLowFraction,
    conclusion,
    isDisorderedWarning,
  };
}
