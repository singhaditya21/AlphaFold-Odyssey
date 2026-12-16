import type { ColorScheme, RenderRepresentation, SurfaceMode } from '../types/odyssey';

export interface DeepLinkSceneState {
  missionId?: string;
  pdbId?: string;
  uniprotId?: string;
  mode?: 'pdb' | 'alphafold' | 'superpose';
  representation?: RenderRepresentation;
  colorScheme?: ColorScheme;
  surfaceMode?: SurfaceMode;
  showVariants?: boolean;
  focusResidue?: number;
}

const VALID_REPS = new Set<RenderRepresentation>([
  'cartoon',
  'ball_and_stick',
  'spacefill',
  'backbone_trace',
  'pocket_focus',
]);

const VALID_COLORS = new Set<ColorScheme>([
  'plddt',
  'secondary_structure',
  'chain',
  'hydrophobicity',
  'element',
  'bfactor',
  'pocket_spotlight',
  'rmsd_deviation',
]);

const VALID_SURFACES = new Set<SurfaceMode>([
  'none',
  'pocket_hologram',
  'full_electrostatic',
  'full_plddt',
]);

export function parseUrlSceneState(search: string): DeepLinkSceneState {
  const params = new URLSearchParams(search.startsWith('?') ? search : `?${search}`);
  const out: DeepLinkSceneState = {};

  const mission = params.get('mission')?.trim();
  if (mission) out.missionId = mission;

  const pdb = params.get('pdb')?.trim().toUpperCase();
  if (pdb && /^[0-9A-Z]{4}$/.test(pdb)) out.pdbId = pdb;

  const uniprot = params.get('uniprot')?.trim().toUpperCase();
  if (uniprot && /^[A-Z0-9]{6,10}$/.test(uniprot)) out.uniprotId = uniprot;

  const mode = params.get('mode')?.trim().toLowerCase();
  if (mode === 'pdb' || mode === 'alphafold' || mode === 'superpose') {
    out.mode = mode;
  }

  const rep = params.get('rep')?.trim() as RenderRepresentation | undefined;
  if (rep && VALID_REPS.has(rep)) {
    out.representation = rep;
  }

  const color = params.get('color')?.trim() as ColorScheme | undefined;
  if (color && VALID_COLORS.has(color)) {
    out.colorScheme = color;
  }

  const surface = params.get('surface')?.trim() as SurfaceMode | undefined;
  if (surface && VALID_SURFACES.has(surface)) {
    out.surfaceMode = surface;
  }

  const variants = params.get('variants')?.trim();
  if (variants === '1' || variants === 'true') out.showVariants = true;
  else if (variants === '0' || variants === 'false') out.showVariants = false;

  const resRaw = params.get('res');
  if (resRaw) {
    const parsedRes = parseInt(resRaw, 10);
    if (!Number.isNaN(parsedRes) && parsedRes > 0) {
      out.focusResidue = parsedRes;
    }
  }

  return out;
}

export function serializeUrlSceneState(state: DeepLinkSceneState): string {
  const params = new URLSearchParams();

  if (state.missionId) {
    params.set('mission', state.missionId);
  } else {
    if (state.pdbId) params.set('pdb', state.pdbId);
    if (state.uniprotId) params.set('uniprot', state.uniprotId);
  }

  if (state.mode) params.set('mode', state.mode);
  if (state.representation && state.representation !== 'cartoon') {
    params.set('rep', state.representation);
  }
  if (state.colorScheme) {
    params.set('color', state.colorScheme);
  }
  if (state.surfaceMode && state.surfaceMode !== 'none') {
    params.set('surface', state.surfaceMode);
  }
  if (state.showVariants) {
    params.set('variants', '1');
  }
  if (state.focusResidue && state.focusResidue > 0) {
    params.set('res', String(state.focusResidue));
  }

  const qs = params.toString();
  return qs ? `?${qs}` : '';
}

export function syncBrowserUrl(state: DeepLinkSceneState): string {
  const qs = serializeUrlSceneState(state);
  if (typeof window === 'undefined') return qs;
  const nextUrl = `${window.location.pathname}${qs}${window.location.hash}`;
  window.history.replaceState(null, '', nextUrl);
  return `${window.location.origin}${nextUrl}`;
}
