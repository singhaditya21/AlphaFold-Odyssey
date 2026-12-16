import type { UniprotFeatureAnnotation, UniprotProfile } from '../types/bioactivity';
import { fetchJsonCached } from './httpCache';

interface RawUniprotEntry {
  primaryAccession: string;
  uniProtkbId?: string;
  proteinDescription?: {
    recommendedName?: { fullName?: { value?: string } };
    submissionNames?: Array<{ fullName?: { value?: string } }>;
  };
  genes?: Array<{ geneName?: { value?: string } }>;
  organism?: { scientificName?: string };
  sequence?: { length?: number };
  comments?: Array<{
    commentType?: string;
    texts?: Array<{ value?: string }>;
  }>;
  uniProtKBCrossReferences?: Array<{
    database?: string;
    id?: string;
    properties?: Array<{ key?: string; value?: string }>;
  }>;
  features?: Array<{
    type?: string;
    description?: string;
    location?: {
      start?: { value?: number };
      end?: { value?: number };
    };
  }>;
}

export interface UniprotSearchCandidate {
  accession: string;
  geneName: string;
  proteinName: string;
  organism: string;
  length: number;
  topPdbId: string | null;
  chemblTargetId: string | null;
}

function parseRawUniprotEntry(raw: RawUniprotEntry): UniprotProfile {
  const proteinName =
    raw.proteinDescription?.recommendedName?.fullName?.value ??
    raw.proteinDescription?.submissionNames?.[0]?.fullName?.value ??
    raw.primaryAccession;

  const geneName = raw.genes?.[0]?.geneName?.value ?? raw.uniProtkbId ?? raw.primaryAccession;
  const organism = raw.organism?.scientificName ?? 'Unknown organism';
  const sequenceLength = raw.sequence?.length ?? 0;

  const fnComment = raw.comments?.find((c) => c.commentType === 'FUNCTION');
  const functionSummary = fnComment?.texts?.[0]?.value ?? '';

  const pdbCrossRefs: UniprotProfile['pdbCrossRefs'] = [];
  let chemblTargetId: string | null = null;

  for (const xref of raw.uniProtKBCrossReferences ?? []) {
    if (xref.database === 'PDB' && xref.id) {
      const propMap = new Map<string, string>();
      for (const p of xref.properties ?? []) {
        if (p.key && p.value) propMap.set(p.key, p.value);
      }
      pdbCrossRefs.push({
        pdbId: xref.id,
        method: propMap.get('Method') ?? 'X-ray',
        resolution: propMap.get('Resolution') ?? '-',
        chains: propMap.get('Chains') ?? 'A',
      });
    } else if (xref.database === 'ChEMBL' && xref.id && !chemblTargetId) {
      chemblTargetId = xref.id;
    }
  }

  // Sort PDB cross-refs by best numeric resolution
  pdbCrossRefs.sort((a, b) => {
    const ra = parseFloat(a.resolution) || 99;
    const rb = parseFloat(b.resolution) || 99;
    return ra - rb;
  });

  const relevantTypes = new Set([
    'Active site',
    'Binding site',
    'Domain',
    'Site',
    'Mutagenesis',
    'Natural variant',
  ]);
  const features: UniprotFeatureAnnotation[] = [];
  for (const f of raw.features ?? []) {
    if (f.type && relevantTypes.has(f.type)) {
      const start = f.location?.start?.value;
      const end = f.location?.end?.value ?? start;
      if (typeof start === 'number' && typeof end === 'number') {
        features.push({
          type: f.type,
          description: f.description || f.type,
          start,
          end,
        });
      }
    }
  }

  return {
    accession: raw.primaryAccession,
    entryName: raw.uniProtkbId ?? raw.primaryAccession,
    proteinName,
    geneName,
    organism,
    sequenceLength,
    functionSummary,
    pdbCrossRefs: pdbCrossRefs.slice(0, 12),
    chemblTargetId,
    features: features.slice(0, 36),
  };
}

export async function fetchUniprotProfile(accessionRaw: string): Promise<UniprotProfile | null> {
  const acc = accessionRaw.trim().toUpperCase();
  if (!acc) return null;
  try {
    const raw = await fetchJsonCached<RawUniprotEntry>(
      `https://rest.uniprot.org/uniprotkb/${encodeURIComponent(acc)}.json`,
      { timeoutMs: 10000 },
    );
    return parseRawUniprotEntry(raw);
  } catch {
    return null;
  }
}

export async function searchUniprotProteins(query: string, limit = 6): Promise<UniprotSearchCandidate[]> {
  const q = query.trim();
  if (q.length < 2) return [];

  try {
    const url =
      `https://rest.uniprot.org/uniprotkb/search?query=${encodeURIComponent(q)}+AND+reviewed:true` +
      `&format=json&size=${limit}`;
    const data = await fetchJsonCached<{ results?: RawUniprotEntry[] }>(url, { timeoutMs: 10000 });
    return (data.results ?? []).map((entry) => {
      const parsed = parseRawUniprotEntry(entry);
      return {
        accession: parsed.accession,
        geneName: parsed.geneName,
        proteinName: parsed.proteinName,
        organism: parsed.organism,
        length: parsed.sequenceLength,
        topPdbId: parsed.pdbCrossRefs[0]?.pdbId ?? null,
        chemblTargetId: parsed.chemblTargetId,
      };
    });
  } catch {
    return [];
  }
}
