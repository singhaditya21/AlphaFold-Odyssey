import * as THREE from 'three';
import type { AtomRecord, ResidueRecord, StructureModel } from '../../types/molecular';
import type { ColorScheme } from '../../types/odyssey';

// Official AlphaFold pLDDT 4-tier confidence palette
export function getPlddtColorHex(plddt: number): number {
  if (plddt >= 90) return 0x1d63ed; // Brighter royal DeepMind sapphire for dark-space contrast
  if (plddt >= 70) return 0x65cbf3; // Confident sky cyan
  if (plddt >= 50) return 0xffdb13; // Low confidence amber-yellow
  return 0xff7d45; // Very low / disordered coral-orange
}

export const ELEMENT_COLORS: Record<string, number> = {
  C: 0x94a3b8,
  N: 0x3b82f6,
  O: 0xef4444,
  S: 0xfacc15,
  P: 0xf97316,
  F: 0x34d399,
  CL: 0x22c55e,
  BR: 0xb45309,
  I: 0x9333ea,
  ZN: 0x67e8f9,
  MG: 0x86efac,
  FE: 0xea580c,
  CA: 0x5eead4,
  H: 0xf8fafc,
};

export const LIGAND_CARBON_HEX = 0xfbbf24; // Warm luminous gold for drug carbon scaffold

const CHAIN_PALETTE = [
  0x38bdf8, // Cyan
  0xa855f7, // Violet
  0x10b981, // Emerald
  0xf59e0b, // Amber
  0xf43f5e, // Rose
  0x6366f1, // Indigo
  0x14b8a6, // Teal
  0xe879f9, // Fuchsia
];

const scratchColorA = new THREE.Color();
const scratchColorB = new THREE.Color();

export function resolveResidueColor(
  residue: ResidueRecord,
  model: StructureModel,
  scheme: ColorScheme,
  outColor: THREE.Color,
): THREE.Color {
  switch (scheme) {
    case 'plddt': {
      if (model.source === 'pdb') {
        // For experimental PDBs where B-factor is thermal displacement (typically 10 - 70 Å²),
        // map low B-factor (rigid < 20) -> royal blue, medium (35) -> cyan, high (> 55) -> amber/orange
        const pseudoPlddt = Math.max(35, Math.min(96, 108 - residue.plddt * 1.1));
        return outColor.setHex(getPlddtColorHex(pseudoPlddt));
      }
      return outColor.setHex(getPlddtColorHex(residue.plddt));
    }

    case 'secondary_structure': {
      if (residue.secondaryStructure === 'helix') return outColor.setHex(0xf43f5e); // Cinematic rose-magenta
      if (residue.secondaryStructure === 'sheet') return outColor.setHex(0x38bdf8); // Electric cyan
      return outColor.setHex(0x94a3b8); // Cool silver-slate loop
    }

    case 'chain': {
      const chainIdx = Math.max(
        0,
        model.chains.findIndex((c) => c.id === residue.chainId),
      );
      return outColor.setHex(CHAIN_PALETTE[chainIdx % CHAIN_PALETTE.length]);
    }

    case 'hydrophobicity': {
      // Kyte-Doolittle: -4.5 (polar teal-blue) -> 0 (pearl slate) -> +4.5 (warm hydrophobic gold-amber)
      const norm = Math.max(-4.5, Math.min(4.5, residue.hydrophobicity)) / 4.5;
      if (norm >= 0) {
        scratchColorA.setHex(0xcbd5e1);
        scratchColorB.setHex(0xf59e0b);
        return outColor.copy(scratchColorA).lerp(scratchColorB, norm);
      }
      scratchColorA.setHex(0xcbd5e1);
      scratchColorB.setHex(0x06b6d4);
      return outColor.copy(scratchColorA).lerp(scratchColorB, -norm);
    }

    case 'bfactor': {
      // Cool blue (low mobility) -> emerald -> warm coral (high mobility)
      const t = Math.max(0, Math.min(1, (residue.plddt - 12) / 68));
      if (t < 0.5) {
        scratchColorA.setHex(0x3b82f6);
        scratchColorB.setHex(0x10b981);
        return outColor.copy(scratchColorA).lerp(scratchColorB, t * 2);
      }
      scratchColorA.setHex(0x10b981);
      scratchColorB.setHex(0xf97316);
      return outColor.copy(scratchColorA).lerp(scratchColorB, (t - 0.5) * 2);
    }

    case 'pocket_spotlight': {
      if (residue.isPocket) {
        return outColor.setHex(0x34d399); // Luminous active-site emerald
      }
      return outColor.setHex(0x334155); // Subdued architectural slate-indigo scaffold
    }

    case 'rmsd_deviation': {
      if (residue.rmsdDeviation === undefined) {
        return outColor.setHex(0x334155); // Unaligned terminal segment
      }
      const d = residue.rmsdDeviation;
      if (d <= 1.2) {
        scratchColorA.setHex(0x1d63ed); // Rigid core sapphire
        scratchColorB.setHex(0x38bdf8); // Low-shift cyan
        return outColor.copy(scratchColorA).lerp(scratchColorB, d / 1.2);
      }
      if (d <= 2.8) {
        scratchColorA.setHex(0x38bdf8);
        scratchColorB.setHex(0xf59e0b); // Medium shift amber
        return outColor.copy(scratchColorA).lerp(scratchColorB, (d - 1.2) / 1.6);
      }
      scratchColorA.setHex(0xf59e0b);
      scratchColorB.setHex(0xf43f5e); // Large induced-fit loop flip crimson-rose
      return outColor.copy(scratchColorA).lerp(scratchColorB, Math.min(1, (d - 2.8) / 2.2));
    }

    case 'element':
    default: {
      return outColor.setHex(0x60a5fa);
    }
  }
}

export function resolveAtomColor(
  atom: AtomRecord,
  model: StructureModel,
  scheme: ColorScheme,
  isLigandAtom: boolean,
  outColor: THREE.Color,
): THREE.Color {
  if (isLigandAtom) {
    if (atom.element === 'C') {
      return outColor.setHex(LIGAND_CARBON_HEX);
    }
    return outColor.setHex(ELEMENT_COLORS[atom.element] ?? 0x38bdf8);
  }

  if (scheme === 'element') {
    return outColor.setHex(ELEMENT_COLORS[atom.element] ?? 0x94a3b8);
  }

  if (atom.residueIndex >= 0) {
    if (atom.element !== 'C' && (scheme === 'pocket_spotlight' || scheme === 'secondary_structure')) {
      // Preserve heteroatom N/O/S tips on sidechains while coloring carbon skeleton by scheme
      return outColor.setHex(ELEMENT_COLORS[atom.element] ?? 0x94a3b8);
    }
    return resolveResidueColor(model.residues[atom.residueIndex], model, scheme, outColor);
  }

  return outColor.setHex(ELEMENT_COLORS[atom.element] ?? 0x94a3b8);
}
