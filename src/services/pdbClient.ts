import { buildProceduralFallbackPdb } from '../data/fallbackStructures';
import { parseStructureText } from '../engine/parsers';
import type { StructureModel } from '../types/molecular';
import { fetchJsonCached, fetchTextCached } from './httpCache';

interface RcsbEntryResponse {
  struct?: { title?: string };
  exptl?: Array<{ method?: string }>;
  rcsb_entry_info?: {
    resolution_combined?: number[];
  };
}

export interface PdbSearchHit {
  pdbId: string;
  score: number;
}

export async function fetchPdbStructure(
  pdbIdRaw: string,
  hints?: { uniprotId?: string; geneSymbol?: string; ligandCode?: string },
): Promise<{ model: StructureModel; isFallback: boolean; warning: string | null }> {
  const pdbId = pdbIdRaw.trim().toUpperCase();

  try {
    // Fetch metadata & coordinates concurrently; fall back to mmCIF if legacy .pdb isn't available
    const metaPromise = fetchJsonCached<RcsbEntryResponse>(
      `https://data.rcsb.org/rest/v1/core/entry/${encodeURIComponent(pdbId)}`,
      { timeoutMs: 10000, retries: 1 },
    ).catch(() => null);

    let coordText = '';
    let formatHint: 'pdb' | 'cif' = 'pdb';

    try {
      coordText = await fetchTextCached(
        `https://files.rcsb.org/download/${encodeURIComponent(pdbId)}.pdb`,
        { timeoutMs: 16000 },
      );
    } catch {
      coordText = await fetchTextCached(
        `https://files.rcsb.org/download/${encodeURIComponent(pdbId)}.cif`,
        { timeoutMs: 18000 },
      );
      formatHint = 'cif';
    }

    const entryMeta = await metaPromise;
    const method = entryMeta?.exptl?.[0]?.method ?? undefined;
    const resolution = entryMeta?.rcsb_entry_info?.resolution_combined?.[0] ?? null;
    const rcsbTitle = entryMeta?.struct?.title;

    const model = parseStructureText(coordText, formatHint, {
      id: pdbId,
      title: rcsbTitle,
      subtitle: `RCSB PDB ${pdbId}${method ? ` · ${method}` : ''}${resolution ? ` (${resolution.toFixed(2)} Å)` : ''}`,
      source: 'pdb',
      pdbId,
      uniprotId: hints?.uniprotId,
      geneSymbol: hints?.geneSymbol,
      experimentalMethod: method,
      resolution,
    });

    return { model, isFallback: false, warning: null };
  } catch (err) {
    const fallbackPdb = buildProceduralFallbackPdb({
      title: `OFFLINE PDB FALLBACK (${pdbId})`,
      ligandCode: hints?.ligandCode ?? 'LIG',
      withLigand: true,
      residueCount: 98,
    });
    const model = parseStructureText(fallbackPdb, 'pdb', {
      id: `${pdbId}-FALLBACK`,
      title: `PDB ${pdbId} (Offline Procedural Fallback)`,
      subtitle: 'Live RCSB PDB unreachable — displaying synthetic holo complex',
      source: 'pdb',
      pdbId,
      uniprotId: hints?.uniprotId,
      geneSymbol: hints?.geneSymbol,
    });
    return {
      model,
      isFallback: true,
      warning: err instanceof Error ? `Live RCSB fetch failed (${err.message}); using procedural fallback.` : 'Using offline fallback.',
    };
  }
}

export async function searchRcsbPdbEntries(searchText: string, limit = 6): Promise<PdbSearchHit[]> {
  const queryPayload = {
    query: {
      type: 'terminal',
      service: 'full_text',
      parameters: {
        value: searchText.trim(),
      },
    },
    return_type: 'entry',
    request_options: {
      paginate: { start: 0, rows: limit },
    },
  };

  try {
    const resp = await fetchJsonCached<{
      result_set?: Array<{ identifier: string; score: number }>;
    }>('https://search.rcsb.org/rcsbsearch/v2/query', {
      method: 'POST',
      body: JSON.stringify(queryPayload),
      timeoutMs: 10000,
    });

    return (resp?.result_set ?? []).map((r) => ({
      pdbId: r.identifier,
      score: r.score,
    }));
  } catch {
    return [];
  }
}
