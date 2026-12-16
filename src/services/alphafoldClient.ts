import { buildProceduralFallbackPdb } from '../data/fallbackStructures';
import { parseStructureText } from '../engine/parsers';
import type { PaeData, StructureModel } from '../types/molecular';
import { fetchJsonCached, fetchTextCached } from './httpCache';
import { parseAlphaFoldPaeJson, synthesizeStructuralPaeApproximation } from './paeAnalyzer';

interface AfdbPredictionEntry {
  entryId: string;
  gene?: string;
  uniprotAccession: string;
  uniprotId?: string;
  uniprotDescription?: string;
  organismScientificName?: string;
  sequenceStart?: number;
  sequenceEnd?: number;
  pdbUrl?: string;
  cifUrl?: string;
  paeDocUrl?: string;
  globalMetricValue?: number;
  fractionPlddtVeryHigh?: number;
  fractionPlddtConfident?: number;
  fractionPlddtLow?: number;
  fractionPlddtVeryLow?: number;
}

export interface AlphaFoldFetchBundle {
  model: StructureModel;
  paeUrl: string | null;
  warning: string | null;
  isFallback: boolean;
}

export async function fetchAlphaFoldStructure(uniprotIdRaw: string): Promise<AlphaFoldFetchBundle> {
  const uniprotId = uniprotIdRaw.trim().toUpperCase();

  try {
    const apiUrl = `https://alphafold.ebi.ac.uk/api/prediction/${encodeURIComponent(uniprotId)}`;
    const entries = await fetchJsonCached<AfdbPredictionEntry[]>(apiUrl, { timeoutMs: 14000 });

    if (!Array.isArray(entries) || entries.length === 0) {
      throw new Error(`No AlphaFold Database prediction found for UniProt ID ${uniprotId}`);
    }

    let warning: string | null = null;
    let entry = entries.find((e) => e.uniprotAccession?.toUpperCase() === uniprotId);
    if (!entry) {
      entry = [...entries].sort((a, b) => (b.sequenceEnd ?? 0) - (a.sequenceEnd ?? 0))[0];
      warning = `Canonical entry unavailable in AFDB; loaded longest isoform ${entry.uniprotAccession} (${entry.sequenceEnd ?? '?'} aa).`;
    }

    const maxLen = Math.max(...entries.map((e) => e.sequenceEnd ?? 0));
    if (maxLen > 2700) {
      warning = `Large protein (${maxLen} aa > 2,700 aa): loaded primary AFDB fragment ${entry.entryId}.`;
    }

    const coordUrl = entry.pdbUrl ?? entry.cifUrl;
    if (!coordUrl) {
      throw new Error(`AlphaFold entry ${entry.entryId} has no coordinate URL.`);
    }

    const formatHint = coordUrl.endsWith('.cif') ? 'cif' : 'pdb';
    const rawCoords = await fetchTextCached(coordUrl, { timeoutMs: 18000 });

    const model = parseStructureText(rawCoords, formatHint, {
      id: entry.entryId,
      title: entry.uniprotDescription ?? `AlphaFold ${uniprotId}`,
      subtitle: `${entry.entryId} · ${entry.organismScientificName ?? 'Predicted Proteome Structure'}`,
      source: 'alphafold',
      uniprotId: entry.uniprotAccession,
      geneSymbol: entry.gene,
      organism: entry.organismScientificName,
      experimentalMethod: 'AlphaFold Monomer Prediction (AFDB)',
      resolution: null,
    });

    return {
      model,
      paeUrl: entry.paeDocUrl ?? null,
      warning,
      isFallback: false,
    };
  } catch (err) {
    // Emergency offline resilience fallback so UI remains interactive
    const fallbackPdb = buildProceduralFallbackPdb({
      title: `OFFLINE ALPHAFOLD FALLBACK (${uniprotId})`,
      withLigand: false,
      residueCount: 110,
    });
    const model = parseStructureText(fallbackPdb, 'pdb', {
      id: `AF-${uniprotId}-FALLBACK`,
      title: `AlphaFold ${uniprotId} (Offline Procedural Fallback)`,
      subtitle: 'Live EBI AFDB unreachable — displaying synthetic confidence fold',
      source: 'alphafold',
      uniprotId,
    });
    return {
      model,
      paeUrl: null,
      warning: err instanceof Error ? `Live AFDB fetch failed (${err.message}); using procedural fallback.` : 'Using offline fallback.',
      isFallback: true,
    };
  }
}

export async function fetchAlphaFoldPae(
  paeUrl: string | null,
  model: StructureModel,
): Promise<PaeData> {
  if (!paeUrl) {
    return synthesizeStructuralPaeApproximation(model);
  }

  try {
    const raw = await fetchJsonCached<unknown>(paeUrl, { timeoutMs: 20000 });
    const plddts = model.residues.map((r) => r.plddt);
    const parsed = parseAlphaFoldPaeJson(raw, model.uniprotId ?? model.id, plddts);
    if (parsed) return parsed;
  } catch {
    // Fall back gracefully to structure-derived PAE approximation if huge PAE JSON times out
  }
  return synthesizeStructuralPaeApproximation(model);
}
