import type {
  BioactivityPoint,
  ChemblDrugMechanism,
  ChemblTargetProfile,
  LipinskiProperties,
} from '../types/bioactivity';
import { fetchJsonCached } from './httpCache';

const CHEMBL_BASE = 'https://www.ebi.ac.uk/chembl/api/data';
const compoundImage = (chemblId: string, prefName?: string | null) => {
  const cleanName = prefName?.trim();
  if (cleanName && /^[A-Za-z0-9 -]+$/.test(cleanName) && !cleanName.startsWith('CHEMBL')) {
    return `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/name/${encodeURIComponent(cleanName)}/PNG?record_type=2d&image_size=320x320`;
  }
  return `${CHEMBL_BASE}/image/${encodeURIComponent(chemblId)}.svg`;
};

const UNIT_TO_NM: Record<string, number> = {
  nm: 1,
  um: 1e3,
  'µm': 1e3,
  mm: 1e6,
  m: 1e9,
  pm: 1e-3,
  fm: 1e-6,
};

export function normalizeToNanomolar(value: number | string | null | undefined, units?: string | null): number | null {
  const num = typeof value === 'number' ? value : typeof value === 'string' ? parseFloat(value) : NaN;
  if (Number.isNaN(num) || num <= 0) return null;
  const key = (units ?? 'nM').trim().toLowerCase();
  const factor = UNIT_TO_NM[key];
  if (!factor) return null;
  return Number((num * factor).toFixed(3));
}

export function pchemblFromNanomolar(valueNm: number): number {
  if (valueNm <= 0) return 0;
  return Number((9 - Math.log10(valueNm)).toFixed(2));
}

interface RawChemblMolecule {
  molecule_chembl_id: string;
  pref_name?: string | null;
  max_phase?: number | string | null;
  first_approval?: number | null;
  molecule_structures?: {
    canonical_smiles?: string | null;
  } | null;
  molecule_properties?: {
    mw_freebase?: string | number | null;
    alogp?: string | number | null;
    psa?: string | number | null;
    hba?: number | null;
    hbd?: number | null;
    rtb?: number | null;
    num_ro5_violations?: number | null;
    qed_weighted?: string | number | null;
    aromatic_rings?: number | null;
    full_molformula?: string | null;
  } | null;
}

function toNum(v: string | number | null | undefined): number | null {
  if (v === null || v === undefined) return null;
  const n = typeof v === 'number' ? v : parseFloat(v);
  return Number.isNaN(n) ? null : n;
}

function extractLipinski(mol?: RawChemblMolecule): LipinskiProperties {
  const p = mol?.molecule_properties;
  return {
    molecularWeight: toNum(p?.mw_freebase),
    alogp: toNum(p?.alogp),
    psa: toNum(p?.psa),
    hba: p?.hba ?? null,
    hbd: p?.hbd ?? null,
    rotatableBonds: p?.rtb ?? null,
    numRo5Violations: p?.num_ro5_violations ?? null,
    qedWeighted: toNum(p?.qed_weighted),
    aromaticRings: p?.aromatic_rings ?? null,
    fullMolFormula: p?.full_molformula ?? null,
  };
}

/**
 * Fetches live drug mechanisms, molecular Lipinski properties, and normalized nanomolar
 * IC50/Ki/Kd bioactivity data from the EMBL-EBI ChEMBL REST API for a given UniProt or ChEMBL target ID,
 * gracefully merging or falling back to a pre-verified baseline profile if offline.
 */
export async function fetchChemblTargetIntelligence(options: {
  uniprotId?: string;
  targetChemblId?: string | null;
  baselineProfile?: ChemblTargetProfile | null;
}): Promise<ChemblTargetProfile | null> {
  const { uniprotId, baselineProfile } = options;
  let targetId = options.targetChemblId ?? baselineProfile?.targetChemblId ?? null;
  let prefName = baselineProfile?.prefName ?? uniprotId ?? 'Target';
  let organism = baselineProfile?.organism ?? 'Homo sapiens';
  let targetType = baselineProfile?.targetType ?? 'SINGLE PROTEIN';

  try {
    if (!targetId && uniprotId) {
      const targetResp = await fetchJsonCached<{
        targets?: Array<{
          target_chembl_id: string;
          pref_name?: string;
          target_type?: string;
          organism?: string;
        }>;
      }>(
        `${CHEMBL_BASE}/target.json?target_components__accession=${encodeURIComponent(uniprotId)}&limit=5`,
        { timeoutMs: 5500, retries: 0 },
      );

      const singleProt =
        targetResp.targets?.find((t) => t.target_type === 'SINGLE PROTEIN') ?? targetResp.targets?.[0];
      if (singleProt) {
        targetId = singleProt.target_chembl_id;
        prefName = singleProt.pref_name ?? prefName;
        targetType = singleProt.target_type ?? targetType;
        organism = singleProt.organism ?? organism;
      }
    }

    if (!targetId) {
      return baselineProfile ?? null;
    }

    // Fetch drug mechanisms and top pChEMBL bioactivities in parallel
    const [mechResp, actResp] = await Promise.all([
      fetchJsonCached<{
        mechanisms?: Array<{
          molecule_chembl_id: string;
          mechanism_of_action?: string;
          action_type?: string;
          max_phase?: number;
        }>;
      }>(`${CHEMBL_BASE}/mechanism.json?target_chembl_id=${encodeURIComponent(targetId)}&limit=12`, {
        timeoutMs: 5500,
        retries: 0,
      }).catch(() => ({ mechanisms: [] })),
      fetchJsonCached<{
        activities?: Array<{
          activity_id: number | string;
          molecule_chembl_id: string;
          molecule_pref_name?: string | null;
          molecule_max_phase?: number | string | null;
          standard_type?: string;
          standard_relation?: string;
          standard_value?: string | number;
          standard_units?: string;
          pchembl_value?: string | number;
          assay_description?: string;
          canonical_smiles?: string | null;
        }>;
      }>(
        `${CHEMBL_BASE}/activity.json?target_chembl_id=${encodeURIComponent(targetId)}` +
          `&standard_type__in=IC50,Ki,Kd&pchembl_value__isnull=false&order_by=-pchembl_value&limit=24`,
        { timeoutMs: 6000, retries: 0 },
      ).catch(() => ({ activities: [] })),
    ]);

    // Deduplicate molecule IDs to batch-fetch full Lipinski & clinical properties
    const molIdsSet = new Set<string>();
    for (const m of mechResp.mechanisms ?? []) {
      if (m.molecule_chembl_id) molIdsSet.add(m.molecule_chembl_id);
    }
    for (const a of (actResp.activities ?? []).slice(0, 12)) {
      if (a.molecule_chembl_id) molIdsSet.add(a.molecule_chembl_id);
    }

    const molMap = new Map<string, RawChemblMolecule>();
    if (molIdsSet.size > 0) {
      const idList = Array.from(molIdsSet).slice(0, 18).join(',');
      const molResp = await fetchJsonCached<{ molecules?: RawChemblMolecule[] }>(
        `${CHEMBL_BASE}/molecule.json?molecule_chembl_id__in=${encodeURIComponent(idList)}&limit=20`,
        { timeoutMs: 5500, retries: 0 },
      ).catch(() => ({ molecules: [] }));

      for (const mol of molResp.molecules ?? []) {
        molMap.set(mol.molecule_chembl_id, mol);
      }
    }

    const seenDrugs = new Set<string>();
    const liveDrugs: ChemblDrugMechanism[] = [];
    for (const m of mechResp.mechanisms ?? []) {
      if (!m.molecule_chembl_id || seenDrugs.has(m.molecule_chembl_id)) continue;
      seenDrugs.add(m.molecule_chembl_id);
      const mol = molMap.get(m.molecule_chembl_id);
      const baselineMatch = baselineProfile?.drugsAndMechanisms.find(
        (d) => d.moleculeChemblId === m.molecule_chembl_id,
      );

      liveDrugs.push({
        moleculeChemblId: m.molecule_chembl_id,
        moleculeName: mol?.pref_name ?? baselineMatch?.moleculeName ?? m.molecule_chembl_id,
        mechanismOfAction: m.mechanism_of_action ?? baselineMatch?.mechanismOfAction ?? 'Targeted modulator',
        actionType: m.action_type ?? baselineMatch?.actionType ?? 'MODULATOR',
        maxPhase: Number(mol?.max_phase ?? m.max_phase ?? baselineMatch?.maxPhase ?? 0),
        firstApproval: mol?.first_approval ?? baselineMatch?.firstApproval ?? null,
        smiles: mol?.molecule_structures?.canonical_smiles ?? baselineMatch?.smiles ?? null,
        pdbLigandCode: baselineMatch?.pdbLigandCode ?? null,
        imageUrl: baselineMatch?.imageUrl ?? compoundImage(m.molecule_chembl_id, mol?.pref_name),
        properties: mol ? extractLipinski(mol) : (baselineMatch?.properties ?? extractLipinski()),
      });
    }

    // Merge baseline curated drugs first if live mechanisms omitted any co-crystallized clinical compound
    if (baselineProfile) {
      for (const baseDrug of baselineProfile.drugsAndMechanisms) {
        if (!seenDrugs.has(baseDrug.moleculeChemblId)) {
          liveDrugs.unshift(baseDrug);
          seenDrugs.add(baseDrug.moleculeChemblId);
        }
      }
    }

    const seenActMols = new Set<string>();
    const liveActivities: BioactivityPoint[] = [];

    for (const act of actResp.activities ?? []) {
      if (!act.molecule_chembl_id || seenActMols.has(act.molecule_chembl_id)) continue;
      const nm = normalizeToNanomolar(act.standard_value, act.standard_units);
      const pchembl = toNum(act.pchembl_value) ?? (nm ? pchemblFromNanomolar(nm) : null);
      if (nm === null || pchembl === null) continue;

      seenActMols.add(act.molecule_chembl_id);
      const mol = molMap.get(act.molecule_chembl_id);

      liveActivities.push({
        activityId: String(act.activity_id),
        moleculeChemblId: act.molecule_chembl_id,
        moleculeName:
          act.molecule_pref_name ?? mol?.pref_name ?? act.molecule_chembl_id,
        standardType: act.standard_type ?? 'IC50',
        standardRelation: act.standard_relation ?? '=',
        valueNm: nm,
        pchemblValue: Number(pchembl.toFixed(2)),
        assayDescription: act.assay_description ?? 'Biochemical target potency assay',
        maxPhase: Number(act.molecule_max_phase ?? mol?.max_phase ?? 0),
        smiles: act.canonical_smiles ?? mol?.molecule_structures?.canonical_smiles ?? null,
        imageUrl: compoundImage(act.molecule_chembl_id, act.molecule_pref_name ?? mol?.pref_name),
        properties: mol ? extractLipinski(mol) : undefined,
      });

      if (liveActivities.length >= 10) break;
    }

    const finalDrugs = liveDrugs.length > 0 ? liveDrugs : (baselineProfile?.drugsAndMechanisms ?? []);
    const finalActivities =
      liveActivities.length > 0 ? liveActivities : (baselineProfile?.topBioactivities ?? []);

    const defaultSelected =
      baselineProfile?.selectedCompoundId ??
      finalDrugs[0]?.moleculeChemblId ??
      finalActivities[0]?.moleculeChemblId ??
      null;

    return {
      targetChemblId: targetId,
      prefName,
      targetType,
      organism,
      uniprotId: uniprotId ?? baselineProfile?.uniprotId ?? '',
      drugsAndMechanisms: finalDrugs,
      topBioactivities: finalActivities,
      selectedCompoundId: defaultSelected,
      isFallback: false,
    };
  } catch {
    return baselineProfile ? { ...baselineProfile, isFallback: true } : null;
  }
}
