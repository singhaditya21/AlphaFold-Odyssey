import type { UniprotProfile } from '../types/bioactivity';
import type { ResidueRecord, StructureModel, Vec3 } from '../types/molecular';
import type { ClinicalVariantSite, OdysseyMission } from '../types/odyssey';

export interface ResolvedVariantMarker {
  site: ClinicalVariantSite;
  matchedResSeq: number;
  chainId: string;
  position: Vec3;
}

function findMatchingResidue(model: StructureModel, targetSeq: number): ResidueRecord | undefined {
  const exact = model.residues.find((r) => r.resSeq === targetSeq);
  if (exact) return exact;

  // Handle mature-peptide vs full-precursor signal-peptide offsets (e.g. EGFR 1M17 <-> P00533 +24 offset)
  if (model.uniprotId === 'P00533' || model.pdbId === '1M17') {
    return (
      model.residues.find((r) => r.resSeq === targetSeq + 24) ??
      model.residues.find((r) => r.resSeq === targetSeq - 24)
    );
  }
  return undefined;
}

/**
 * Resolves curated oncology/resistance variants and live UniProtKB natural/mutagenesis
 * variants onto 3D Cα/residue centers of the currently loaded StructureModel.
 */
export function resolveClinicalVariantsOnModel(params: {
  model: StructureModel | null;
  mission: OdysseyMission | null;
  uniprotProfile: UniprotProfile | null;
}): ResolvedVariantMarker[] {
  const { model, mission, uniprotProfile } = params;
  if (!model || model.residues.length === 0) return [];

  const candidateSites: ClinicalVariantSite[] = [];
  const seenSeqs = new Set<number>();

  if (mission?.clinicalVariants) {
    for (const v of mission.clinicalVariants) {
      candidateSites.push(v);
      seenSeqs.add(v.resSeq);
    }
  }

  if (uniprotProfile) {
    for (const feat of uniprotProfile.features) {
      if (feat.type !== 'Natural variant' && feat.type !== 'Mutagenesis') continue;
      if (feat.start !== feat.end || seenSeqs.has(feat.start)) continue;

      const desc = feat.description || '';
      const isDiseaseOrResistance = /cancer|tumor|carcinoma|syndrome|resistance|oncogen|pathogen|leukemia|melanoma/i.test(
        desc,
      );
      if (!isDiseaseOrResistance && candidateSites.length >= 6) continue;

      seenSeqs.add(feat.start);
      candidateSites.push({
        resSeq: feat.start,
        mutation: `Var #${feat.start}`,
        clinicalSignificance: /resistance/i.test(desc)
          ? 'Drug Resistance'
          : isDiseaseOrResistance
            ? 'Pathogenic / Oncogenic'
            : 'Functional Hotspot',
        phenotype: desc.slice(0, 140),
        source: 'UniProt Variant',
      });

      if (candidateSites.length >= 10) break;
    }
  }

  const resolved: ResolvedVariantMarker[] = [];
  for (const site of candidateSites) {
    const res = findMatchingResidue(model, site.resSeq);
    if (!res) continue;
    resolved.push({
      site,
      matchedResSeq: res.resSeq,
      chainId: res.chainId,
      position: res.center,
    });
  }

  return resolved;
}
