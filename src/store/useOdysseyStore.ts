import { create } from 'zustand';
import { DEFAULT_MISSION_ID, ODYSSEY_MISSIONS } from '../data/missions';
import { superposeStructures } from '../engine/analysis/kabsch';
import { parseStructureText } from '../engine/parsers';
import type { MolecularUniverseEngine } from '../engine/MolecularUniverseEngine';
import { fetchAlphaFoldPae, fetchAlphaFoldStructure } from '../services/alphafoldClient';
import { fetchChemblTargetIntelligence } from '../services/chemblClient';
import { generateDynamicTourChapters } from '../services/dynamicTourGenerator';
import { streamCopilotResponse } from '../services/geminiCopilot';
import { synthesizeStructuralPaeApproximation } from '../services/paeAnalyzer';
import { fetchPdbStructure } from '../services/pdbClient';
import { fetchUniprotProfile } from '../services/uniprotClient';
import { parseUrlSceneState, syncBrowserUrl } from '../services/urlStateSync';
import type { ChemblTargetProfile, UniprotProfile } from '../types/bioactivity';
import type { PaeData, StructureModel, SuperpositionResult, Vec3 } from '../types/molecular';
import type {
  ColorScheme,
  CopilotMessage,
  DistanceMeasurement,
  HoverInspection,
  QualityPreset,
  RenderRepresentation,
  RightDeckTab,
  SceneActionCommand,
  SurfaceMode,
} from '../types/odyssey';

interface OdysseyState {
  // Engine reference
  engine: MolecularUniverseEngine | null;
  setEngine: (engine: MolecularUniverseEngine | null) => void;

  // Mission & Active Structures
  activeMissionId: string | null;
  activeMode: 'pdb' | 'alphafold' | 'upload';
  activeModel: StructureModel | null;
  cachedPdbModel: StructureModel | null;
  cachedAlphaFoldModel: StructureModel | null;

  // Superposition state
  isSuperposed: boolean;
  superposedGhostModel: StructureModel | null;
  superpositionResult: SuperpositionResult | null;

  // Loading & Diagnostics
  isLoadingStructure: boolean;
  loadingStage: string;
  warningBanner: string | null;
  dismissWarning: () => void;

  // Scientific Enrichment Data
  paeData: PaeData | null;
  isLoadingPae: boolean;
  chemblProfile: ChemblTargetProfile | null;
  isLoadingChembl: boolean;
  uniprotProfile: UniprotProfile | null;

  // 3D Visualization Controls
  representation: RenderRepresentation;
  colorScheme: ColorScheme;
  surfaceMode: SurfaceMode;
  qualityPreset: QualityPreset;
  showInteractions: boolean;
  show3DLabels: boolean;
  showVariantMarkers: boolean;
  autoRotate: boolean;
  thermalDisorder: boolean;
  signalWave: boolean;
  highlightedRange: [number, number] | null;
  selectedResidueIndex: number | null;
  hoverInfo: HoverInspection | null;

  // 3D Laser Distance Ruler
  measureMode: boolean;
  pendingMeasurePick: { label: string; position: Vec3 } | null;
  measurements: DistanceMeasurement[];

  // Guided Odyssey Story Tour
  isTourActive: boolean;
  tourChapterIndex: number;

  // HUD Panels & Modals
  rightTab: RightDeckTab;
  isLeftDockCollapsed: boolean;
  isRightDockCollapsed: boolean;
  isAtlasOpen: boolean;
  isApiKeyModalOpen: boolean;
  isShortcutsOpen: boolean;

  // Gemini AI Copilot
  copilotMessages: CopilotMessage[];
  isCopilotStreaming: boolean;
  attachVisionSnapshot: boolean;

  // Actions
  bootFromUrlOrDefault: () => Promise<void>;
  getShareableSceneUrl: () => string;
  loadMission: (missionId: string, preferredMode?: 'pdb' | 'alphafold') => Promise<void>;
  switchStructureSource: (mode: 'pdb' | 'alphafold') => Promise<void>;
  loadCustomAccession: (params: {
    pdbId?: string;
    uniprotId?: string;
    geneSymbol?: string;
    chemblTargetId?: string | null;
    preferSource?: 'pdb' | 'alphafold';
  }) => Promise<void>;
  loadUploadedFile: (filename: string, content: string) => void;
  toggleSuperposition: () => Promise<void>;

  setRepresentation: (rep: RenderRepresentation) => void;
  setColorScheme: (scheme: ColorScheme) => void;
  setSurfaceMode: (mode: SurfaceMode) => void;
  setQualityPreset: (preset: QualityPreset) => void;
  setShowInteractions: (show: boolean) => void;
  setShow3DLabels: (show: boolean) => void;
  setShowVariantMarkers: (show: boolean) => void;
  setAutoRotate: (enabled: boolean) => void;
  setThermalDisorder: (enabled: boolean) => void;
  setSignalWave: (enabled: boolean) => void;
  setHoverInfo: (info: HoverInspection | null) => void;
  selectResidue: (residueIndex: number | null, flyTo?: boolean) => void;
  highlightDomainRange: (range: [number, number] | null, flyTo?: boolean) => void;
  focusBoundLigand: () => void;
  resetCameraView: () => void;

  toggleMeasureMode: () => void;
  recordMeasurePick: (pick: { label: string; position: Vec3 }) => void;
  clearMeasurements: () => void;

  startOdysseyTour: () => Promise<void>;
  setTourChapter: (index: number) => Promise<void>;
  stopOdysseyTour: () => void;

  setRightTab: (tab: RightDeckTab) => void;
  setLeftDockCollapsed: (collapsed: boolean) => void;
  setRightDockCollapsed: (collapsed: boolean) => void;
  setSelectedChemblCompound: (chemblId: string) => void;
  setAtlasOpen: (open: boolean) => void;
  setApiKeyModalOpen: (open: boolean) => void;
  setShortcutsOpen: (open: boolean) => void;

  sendCopilotPrompt: (prompt: string) => Promise<void>;
  setAttachVisionSnapshot: (attach: boolean) => void;
  executeSceneCommand: (cmd: SceneActionCommand) => Promise<void>;
}

let activeLoadRequestToken = 0;

export const useOdysseyStore = create<OdysseyState>((set, get) => ({
  engine: null,
  setEngine: (engine) => {
    set({ engine });
    const state = get();
    if (engine && state.activeModel) {
      engine.setRepresentation(state.representation);
      engine.setColorScheme(state.colorScheme);
      engine.setSurfaceMode(state.surfaceMode);
      engine.setShowInteractions(state.showInteractions);
      engine.setAutoRotate(state.autoRotate);
      engine.setThermalDisorder(state.thermalDisorder);
      engine.setSignalWave(state.signalWave);
      engine.setQualityPreset(state.qualityPreset);
      engine.setStructure(state.activeModel, { fitCamera: true });
      if (state.isSuperposed && state.superposedGhostModel) {
        engine.setSuperposedModel(state.superposedGhostModel);
      }
    }
  },

  activeMissionId: DEFAULT_MISSION_ID,
  activeMode: 'pdb',
  activeModel: null,
  cachedPdbModel: null,
  cachedAlphaFoldModel: null,

  isSuperposed: false,
  superposedGhostModel: null,
  superpositionResult: null,

  isLoadingStructure: true,
  loadingStage: 'Initializing Molecular Universe...',
  warningBanner: null,
  dismissWarning: () => set({ warningBanner: null }),

  paeData: null,
  isLoadingPae: false,
  chemblProfile: ODYSSEY_MISSIONS[0].curatedChemblProfile,
  isLoadingChembl: false,
  uniprotProfile: null,

  representation: 'cartoon',
  colorScheme: 'secondary_structure',
  surfaceMode: 'pocket_hologram',
  qualityPreset: 'balanced',
  showInteractions: true,
  show3DLabels: true,
  showVariantMarkers: false,
  autoRotate: false,
  thermalDisorder: false,
  signalWave: true,
  highlightedRange: null,
  selectedResidueIndex: null,
  hoverInfo: null,

  measureMode: false,
  pendingMeasurePick: null,
  measurements: [],

  isTourActive: false,
  tourChapterIndex: 0,

  rightTab: 'structure',
  isLeftDockCollapsed: typeof window !== 'undefined' ? window.innerWidth < 1150 : false,
  isRightDockCollapsed: false,
  isAtlasOpen: false,
  isApiKeyModalOpen: false,
  isShortcutsOpen: false,

  copilotMessages: [
    {
      id: 'welcome-msg',
      role: 'assistant',
      timestamp: Date.now(),
      source: 'local_intelligence',
      content:
        'Welcome to **AlphaFold Odyssey**. Explore any flagship mission or search across **AlphaFold DB**, **RCSB PDB**, **UniProt**, and **ChEMBL**. Ask me about binding-pocket interactions, pLDDT/PAE folding confidence, Kabsch superposition, or clinical inhibitor SAR.',
      actions: [
        { label: 'Inspect Drug Pocket', command: { type: 'focus_ligand' } },
        { label: 'Superpose AF & PDB', command: { type: 'toggle_superposition' } },
      ],
    },
  ],
  isCopilotStreaming: false,
  attachVisionSnapshot: false,

  getShareableSceneUrl: () => {
    const s = get();
    const resSeq =
      s.selectedResidueIndex !== null && s.activeModel?.residues[s.selectedResidueIndex]
        ? s.activeModel.residues[s.selectedResidueIndex].resSeq
        : undefined;
    return syncBrowserUrl({
      missionId: s.activeMissionId ?? undefined,
      pdbId: s.activeMissionId ? undefined : s.activeModel?.pdbId,
      uniprotId: s.activeMissionId ? undefined : s.activeModel?.uniprotId,
      mode: s.isSuperposed ? 'superpose' : s.activeMode === 'upload' ? undefined : s.activeMode,
      representation: s.representation,
      colorScheme: s.colorScheme,
      surfaceMode: s.surfaceMode,
      showVariants: s.showVariantMarkers,
      focusResidue: resSeq,
    });
  },

  bootFromUrlOrDefault: async () => {
    const parsed =
      typeof window !== 'undefined' ? parseUrlSceneState(window.location.search) : {};

    if (parsed.showVariants !== undefined) {
      set({ showVariantMarkers: parsed.showVariants });
    }

    if (parsed.missionId && ODYSSEY_MISSIONS.some((m) => m.id === parsed.missionId)) {
      const baseMode = parsed.mode === 'alphafold' ? 'alphafold' : 'pdb';
      await get().loadMission(parsed.missionId, parsed.mode ? baseMode : undefined);
    } else if (parsed.pdbId || parsed.uniprotId) {
      await get().loadCustomAccession({
        pdbId: parsed.pdbId,
        uniprotId: parsed.uniprotId,
        preferSource: parsed.mode === 'alphafold' ? 'alphafold' : 'pdb',
      });
    } else {
      await get().loadMission(DEFAULT_MISSION_ID);
    }

    if (parsed.mode === 'superpose' && !get().isSuperposed) {
      await get().toggleSuperposition();
    }
    if (parsed.representation) {
      get().setRepresentation(parsed.representation);
    }
    if (parsed.colorScheme) {
      get().setColorScheme(parsed.colorScheme);
    }
    if (parsed.surfaceMode) {
      get().setSurfaceMode(parsed.surfaceMode);
    }
    if (parsed.focusResidue) {
      get().engine?.flyToResidue(parsed.focusResidue);
    }
    get().getShareableSceneUrl();
  },

  loadMission: async (missionId, preferredMode) => {
    const mission = ODYSSEY_MISSIONS.find((m) => m.id === missionId) ?? ODYSSEY_MISSIONS[0];
    const mode = preferredMode ?? mission.defaultMode;
    const token = ++activeLoadRequestToken;

    const initialScheme: ColorScheme = mode === 'alphafold' ? 'plddt' : 'secondary_structure';
    const initialSurface: SurfaceMode = mode === 'pdb' ? 'pocket_hologram' : 'none';
    const initialThermal = mode === 'alphafold' && mission.id === 'tp53-guardian';

    set({
      activeMissionId: mission.id,
      activeMode: mode,
      isLoadingStructure: true,
      loadingStage:
        mode === 'alphafold'
          ? `Fetching AlphaFold ${mission.uniprotId} (${mission.geneSymbol})...`
          : `Fetching Crystal Complex PDB ${mission.pdbId} (${mission.ligandName})...`,
      warningBanner: null,
      cachedPdbModel: null,
      cachedAlphaFoldModel: null,
      isSuperposed: false,
      superposedGhostModel: null,
      superpositionResult: null,
      isLoadingPae: false,
      highlightedRange: null,
      selectedResidueIndex: null,
      measurements: [],
      pendingMeasurePick: null,
      chemblProfile: mission.curatedChemblProfile,
      colorScheme: initialScheme,
      surfaceMode: initialSurface,
      representation: 'cartoon',
      thermalDisorder: initialThermal,
    });

    const engine = get().engine;
    if (engine) {
      engine.setSuperposedModel(null);
      engine.setMeasurements([], null);
      engine.setRepresentation('cartoon');
      engine.setColorScheme(initialScheme);
      engine.setSurfaceMode(initialSurface);
      engine.setThermalDisorder(initialThermal);
    }

    // Kick off UniProt & ChEMBL live enrichment in background
    set({ isLoadingChembl: true });
    fetchUniprotProfile(mission.uniprotId).then((uni) => {
      if (activeLoadRequestToken === token) set({ uniprotProfile: uni });
    });
    fetchChemblTargetIntelligence({
      uniprotId: mission.uniprotId,
      targetChemblId: mission.chemblTargetId,
      baselineProfile: mission.curatedChemblProfile,
    })
      .then((chem) => {
        if (activeLoadRequestToken === token) {
          set({ chemblProfile: chem, isLoadingChembl: false });
        }
      })
      .finally(() => {
        if (activeLoadRequestToken === token) {
          set({ isLoadingChembl: false });
        }
      });

    if (mode === 'pdb') {
      const { model, warning } = await fetchPdbStructure(mission.pdbId, {
        uniprotId: mission.uniprotId,
        geneSymbol: mission.geneSymbol,
        ligandCode: mission.ligandCode,
      });
      if (activeLoadRequestToken !== token) return;

      const approxPae = synthesizeStructuralPaeApproximation(model);
      set({
        activeModel: model,
        cachedPdbModel: model,
        paeData: approxPae,
        isLoadingStructure: false,
        warningBanner: warning,
      });
      get().engine?.setStructure(model, { fitCamera: true });
      get().getShareableSceneUrl();
    } else {
      const af = await fetchAlphaFoldStructure(mission.uniprotId);
      if (activeLoadRequestToken !== token) return;

      const approxPae = synthesizeStructuralPaeApproximation(af.model);
      set({
        activeModel: af.model,
        cachedAlphaFoldModel: af.model,
        paeData: approxPae,
        isLoadingStructure: false,
        warningBanner: af.warning,
        isLoadingPae: Boolean(af.paeUrl),
      });
      get().engine?.setStructure(af.model, { fitCamera: true });
      get().getShareableSceneUrl();

      if (af.paeUrl) {
        fetchAlphaFoldPae(af.paeUrl, af.model)
          .then((livePae) => {
            if (activeLoadRequestToken === token) {
              set({ paeData: livePae, isLoadingPae: false });
            }
          })
          .finally(() => {
            set({ isLoadingPae: false });
          });
      }
    }
  },

  switchStructureSource: async (mode) => {
    const state = get();
    if (state.activeMode === mode && !state.isSuperposed && state.activeModel) return;

    const mission = ODYSSEY_MISSIONS.find((m) => m.id === state.activeMissionId);
    const uniprotId = state.activeModel?.uniprotId ?? mission?.uniprotId;
    const pdbId = state.activeModel?.pdbId ?? mission?.pdbId ?? state.uniprotProfile?.pdbCrossRefs[0]?.pdbId;
    const token = ++activeLoadRequestToken;

    set({
      isSuperposed: false,
      superposedGhostModel: null,
      superpositionResult: null,
      isLoadingPae: false,
      highlightedRange: null,
    });
    state.engine?.setSuperposedModel(null);

    if (mode === 'pdb') {
      if (!pdbId) {
        set({ warningBanner: 'No experimental PDB cross-reference available for this protein.' });
        return;
      }
      if (state.cachedPdbModel) {
        const nextScheme: ColorScheme = 'secondary_structure';
        set({
          activeMode: 'pdb',
          activeModel: state.cachedPdbModel,
          colorScheme: nextScheme,
          paeData: synthesizeStructuralPaeApproximation(state.cachedPdbModel),
        });
        state.engine?.setColorScheme(nextScheme);
        state.engine?.setStructure(state.cachedPdbModel, { fitCamera: true });
        return;
      }

      set({
        activeMode: 'pdb',
        isLoadingStructure: true,
        loadingStage: `Fetching RCSB PDB ${pdbId}...`,
      });
      const { model, warning } = await fetchPdbStructure(pdbId, {
        uniprotId,
        geneSymbol: mission?.geneSymbol ?? state.uniprotProfile?.geneName,
        ligandCode: mission?.ligandCode,
      });
      if (activeLoadRequestToken !== token) return;

      set({
        activeModel: model,
        cachedPdbModel: model,
        colorScheme: 'secondary_structure',
        paeData: synthesizeStructuralPaeApproximation(model),
        isLoadingStructure: false,
        warningBanner: warning,
      });
      get().engine?.setColorScheme('secondary_structure');
      get().engine?.setStructure(model, { fitCamera: true });
      get().getShareableSceneUrl();
    } else {
      if (!uniprotId) {
        set({ warningBanner: 'No UniProt accession linked to fetch an AlphaFold model.' });
        return;
      }
      if (state.cachedAlphaFoldModel) {
        set({
          activeMode: 'alphafold',
          activeModel: state.cachedAlphaFoldModel,
          colorScheme: 'plddt',
          surfaceMode: 'none',
        });
        state.engine?.setColorScheme('plddt');
        state.engine?.setSurfaceMode('none');
        state.engine?.setStructure(state.cachedAlphaFoldModel, { fitCamera: true });
        return;
      }

      set({
        activeMode: 'alphafold',
        isLoadingStructure: true,
        loadingStage: `Fetching AlphaFold ${uniprotId}...`,
      });
      const af = await fetchAlphaFoldStructure(uniprotId);
      if (activeLoadRequestToken !== token) return;

      set({
        activeModel: af.model,
        cachedAlphaFoldModel: af.model,
        colorScheme: 'plddt',
        surfaceMode: 'none',
        paeData: synthesizeStructuralPaeApproximation(af.model),
        isLoadingStructure: false,
        warningBanner: af.warning,
        isLoadingPae: Boolean(af.paeUrl),
      });
      get().engine?.setColorScheme('plddt');
      get().engine?.setSurfaceMode('none');
      get().engine?.setStructure(af.model, { fitCamera: true });
      get().getShareableSceneUrl();

      if (af.paeUrl) {
        fetchAlphaFoldPae(af.paeUrl, af.model)
          .then((livePae) => {
            if (activeLoadRequestToken === token) {
              set({ paeData: livePae, isLoadingPae: false });
            }
          })
          .finally(() => {
            set({ isLoadingPae: false });
          });
      }
    }
  },

  loadCustomAccession: async (params) => {
    const token = ++activeLoadRequestToken;
    const prefer = params.preferSource ?? (params.pdbId && !params.uniprotId ? 'pdb' : 'alphafold');

    set({
      activeMissionId: null,
      isTourActive: false,
      isSuperposed: false,
      superposedGhostModel: null,
      superpositionResult: null,
      cachedPdbModel: null,
      cachedAlphaFoldModel: null,
      highlightedRange: null,
      selectedResidueIndex: null,
      isLoadingStructure: true,
      loadingStage: params.pdbId
        ? `Loading RCSB PDB ${params.pdbId.toUpperCase()}...`
        : `Loading AlphaFold ${params.uniprotId?.toUpperCase()}...`,
      warningBanner: null,
      chemblProfile: null,
      uniprotProfile: null,
    });

    get().engine?.setSuperposedModel(null);

    let resolvedUniprot = params.uniprotId?.trim().toUpperCase();
    let resolvedPdb = params.pdbId?.trim().toUpperCase();
    let resolvedChembl = params.chemblTargetId ?? null;

    if (resolvedUniprot) {
      fetchUniprotProfile(resolvedUniprot).then((uni) => {
        if (activeLoadRequestToken !== token || !uni) return;
        set({ uniprotProfile: uni });
        if (!resolvedPdb && uni.pdbCrossRefs[0]) {
          resolvedPdb = uni.pdbCrossRefs[0].pdbId;
        }
        fetchChemblTargetIntelligence({
          uniprotId: uni.accession,
          targetChemblId: resolvedChembl ?? uni.chemblTargetId,
        }).then((chem) => {
          if (activeLoadRequestToken === token) set({ chemblProfile: chem, isLoadingChembl: false });
        });
      });
    }

    if (prefer === 'pdb' && resolvedPdb) {
      const { model, warning } = await fetchPdbStructure(resolvedPdb, {
        uniprotId: resolvedUniprot,
        geneSymbol: params.geneSymbol,
      });
      if (activeLoadRequestToken !== token) return;

      const scheme: ColorScheme = model.ligands.length > 0 ? 'secondary_structure' : 'chain';
      const surf: SurfaceMode = model.ligands.length > 0 ? 'pocket_hologram' : 'none';

      set({
        activeMode: 'pdb',
        activeModel: model,
        cachedPdbModel: model,
        colorScheme: scheme,
        surfaceMode: surf,
        paeData: synthesizeStructuralPaeApproximation(model),
        isLoadingStructure: false,
        warningBanner: warning,
      });
      const eng = get().engine;
      if (eng) {
        eng.setColorScheme(scheme);
        eng.setSurfaceMode(surf);
        eng.setStructure(model, { fitCamera: true });
      }
    } else if (resolvedUniprot) {
      const af = await fetchAlphaFoldStructure(resolvedUniprot);
      if (activeLoadRequestToken !== token) return;

      set({
        activeMode: 'alphafold',
        activeModel: af.model,
        cachedAlphaFoldModel: af.model,
        colorScheme: 'plddt',
        surfaceMode: 'none',
        paeData: synthesizeStructuralPaeApproximation(af.model),
        isLoadingStructure: false,
        warningBanner: af.warning,
        isLoadingPae: Boolean(af.paeUrl),
      });
      const eng = get().engine;
      if (eng) {
        eng.setColorScheme('plddt');
        eng.setSurfaceMode('none');
        eng.setStructure(af.model, { fitCamera: true });
      }
      if (af.paeUrl) {
        fetchAlphaFoldPae(af.paeUrl, af.model)
          .then((livePae) => {
            if (activeLoadRequestToken === token) {
              set({ paeData: livePae, isLoadingPae: false });
            }
          })
          .finally(() => {
            set({ isLoadingPae: false });
          });
      }
    } else {
      set({
        isLoadingStructure: false,
        warningBanner: 'Provide a valid PDB ID (4 chars, e.g. 6OIM) or UniProt ID (e.g. P00533).',
      });
    }
  },

  loadUploadedFile: (filename, content) => {
    try {
      const ext = filename.toLowerCase().endsWith('.cif') || filename.toLowerCase().endsWith('.mmcif') ? 'cif' : 'pdb';
      const model = parseStructureText(content, ext, {
        id: filename.replace(/\.(pdb|cif|mmcif)$/i, ''),
        title: filename,
        subtitle: `Local Uploaded ${ext.toUpperCase()} Coordinate File`,
        source: 'upload',
      });
      if (model.atoms.length === 0) {
        set({ warningBanner: `No valid ATOM/HETATM coordinates found in ${filename}.` });
        return;
      }

      set({
        activeMissionId: null,
        activeMode: 'upload',
        activeModel: model,
        isSuperposed: false,
        superposedGhostModel: null,
        superpositionResult: null,
        paeData: synthesizeStructuralPaeApproximation(model),
        colorScheme: 'secondary_structure',
        surfaceMode: model.ligands.length > 0 ? 'pocket_hologram' : 'none',
        isTourActive: false,
        warningBanner: null,
      });
      const eng = get().engine;
      if (eng) {
        eng.setSuperposedModel(null);
        eng.setColorScheme('secondary_structure');
        eng.setSurfaceMode(model.ligands.length > 0 ? 'pocket_hologram' : 'none');
        eng.setStructure(model, { fitCamera: true });
      }
    } catch (err) {
      set({
        warningBanner: err instanceof Error ? `Failed to parse ${filename}: ${err.message}` : `Failed to parse ${filename}`,
      });
    }
  },

  toggleSuperposition: async () => {
    const state = get();
    if (state.isSuperposed) {
      set({
        isSuperposed: false,
        superposedGhostModel: null,
        superpositionResult: null,
      });
      state.engine?.setSuperposedModel(null);
      return;
    }

    const mission = ODYSSEY_MISSIONS.find((m) => m.id === state.activeMissionId);
    const uniprotId = state.activeModel?.uniprotId ?? mission?.uniprotId ?? state.uniprotProfile?.accession;
    const pdbId = state.activeModel?.pdbId ?? mission?.pdbId ?? state.uniprotProfile?.pdbCrossRefs[0]?.pdbId;

    if (!uniprotId || !pdbId) {
      set({
        warningBanner:
          'Kabsch superposition requires both an AlphaFold UniProt ID and an experimental PDB cross-reference.',
      });
      return;
    }

    set({
      isLoadingStructure: true,
      loadingStage: `Running Kabsch 3D SVD Alignment (AlphaFold ${uniprotId} ↔ PDB ${pdbId})...`,
    });

    try {
      let pdbModel = state.cachedPdbModel;
      if (!pdbModel) {
        const res = await fetchPdbStructure(pdbId, {
          uniprotId,
          geneSymbol: mission?.geneSymbol,
          ligandCode: mission?.ligandCode,
        });
        pdbModel = res.model;
      }

      let afModel = state.cachedAlphaFoldModel;
      if (!afModel) {
        const res = await fetchAlphaFoldStructure(uniprotId);
        afModel = res.model;
      }

      // Align AlphaFold (mobile) onto Experimental Holo PDB (target) so bound drug coordinates remain stationary!
      const { alignedMobileModel, result } = superposeStructures(pdbModel, afModel);

      set({
        activeMode: 'pdb',
        activeModel: pdbModel,
        cachedPdbModel: pdbModel,
        cachedAlphaFoldModel: afModel,
        isSuperposed: true,
        superposedGhostModel: alignedMobileModel,
        superpositionResult: result,
        isLoadingStructure: false,
      });

      const eng = get().engine;
      if (eng) {
        eng.setStructure(pdbModel, { fitCamera: true });
        eng.setSuperposedModel(alignedMobileModel);
      }
      get().getShareableSceneUrl();
    } catch (err) {
      set({
        isLoadingStructure: false,
        warningBanner: err instanceof Error ? `Superposition failed: ${err.message}` : 'Superposition failed.',
      });
    }
  },

  setRepresentation: (rep) => {
    set({ representation: rep });
    get().engine?.setRepresentation(rep);
    get().getShareableSceneUrl();
  },

  setColorScheme: (scheme) => {
    set({ colorScheme: scheme });
    get().engine?.setColorScheme(scheme);
    get().getShareableSceneUrl();
  },

  setSurfaceMode: (mode) => {
    set({ surfaceMode: mode });
    get().engine?.setSurfaceMode(mode);
    get().getShareableSceneUrl();
  },

  setQualityPreset: (preset) => {
    set({ qualityPreset: preset });
    get().engine?.setQualityPreset(preset);
  },

  setShowInteractions: (show) => {
    set({ showInteractions: show });
    get().engine?.setShowInteractions(show);
  },

  setShow3DLabels: (show) => set({ show3DLabels: show }),

  setShowVariantMarkers: (show) => {
    set({ showVariantMarkers: show });
    get().getShareableSceneUrl();
  },

  setAutoRotate: (enabled) => {
    set({ autoRotate: enabled });
    get().engine?.setAutoRotate(enabled);
  },

  setThermalDisorder: (enabled) => {
    set({ thermalDisorder: enabled });
    get().engine?.setThermalDisorder(enabled);
  },

  setSignalWave: (enabled) => {
    set({ signalWave: enabled });
    get().engine?.setSignalWave(enabled);
  },

  setHoverInfo: (info) => set({ hoverInfo: info }),

  selectResidue: (residueIndex, flyTo = true) => {
    const model = get().activeModel;
    if (residueIndex === null || !model || !model.residues[residueIndex]) {
      set({ selectedResidueIndex: null });
      return;
    }
    const res = model.residues[residueIndex];
    set({ selectedResidueIndex: residueIndex });
    if (flyTo) {
      get().engine?.flyToResidue(res.resSeq, res.chainId);
    }
  },

  highlightDomainRange: (range, flyTo = true) => {
    set({ highlightedRange: range });
    get().engine?.highlightResidueRange(range, flyTo);
  },

  focusBoundLigand: () => {
    get().engine?.flyToLigand();
  },

  resetCameraView: () => {
    set({ highlightedRange: null, selectedResidueIndex: null });
    get().engine?.resetCamera(true);
  },

  toggleMeasureMode: () => {
    const next = !get().measureMode;
    set({ measureMode: next, pendingMeasurePick: null });
    const eng = get().engine;
    eng?.setMeasureMode(next);
    eng?.setMeasurements(get().measurements, null);
  },

  recordMeasurePick: (pick) => {
    const state = get();
    if (!state.pendingMeasurePick) {
      set({ pendingMeasurePick: pick });
      state.engine?.setMeasurements(state.measurements, pick.position);
      return;
    }

    const a = state.pendingMeasurePick;
    const b = pick;
    const dist = Math.sqrt(
      (a.position.x - b.position.x) ** 2 +
        (a.position.y - b.position.y) ** 2 +
        (a.position.z - b.position.z) ** 2,
    );

    const nextList: DistanceMeasurement[] = [
      ...state.measurements,
      {
        id: `m-${Date.now()}`,
        labelA: a.label,
        labelB: b.label,
        posA: a.position,
        posB: b.position,
        distance: Number(dist.toFixed(2)),
      },
    ];

    set({ measurements: nextList, pendingMeasurePick: null });
    state.engine?.setMeasurements(nextList, null);
  },

  clearMeasurements: () => {
    set({ measurements: [], pendingMeasurePick: null });
    get().engine?.setMeasurements([], null);
  },

  startOdysseyTour: async () => {
    set({ isTourActive: true, tourChapterIndex: 0 });
    await get().setTourChapter(0);
  },

  setTourChapter: async (index) => {
    const state = get();
    const mission = ODYSSEY_MISSIONS.find((m) => m.id === state.activeMissionId);
    const chapters = mission
      ? mission.chapters
      : state.activeModel
        ? generateDynamicTourChapters({
            model: state.activeModel,
            paeData: state.paeData,
            uniprotProfile: state.uniprotProfile,
          })
        : [];
    if (chapters.length === 0) return;
    const clamped = Math.max(0, Math.min(chapters.length - 1, index));
    const chapter = chapters[clamped];
    set({ tourChapterIndex: clamped, isTourActive: true });

    if (chapter.targetStructure === 'superpose') {
      if (!get().isSuperposed) {
        await get().toggleSuperposition();
      }
    } else if (chapter.targetStructure === 'pdb' || chapter.targetStructure === 'alphafold') {
      if (get().isSuperposed || get().activeMode !== chapter.targetStructure) {
        await get().switchStructureSource(chapter.targetStructure);
      }
    }

    if (chapter.representation) get().setRepresentation(chapter.representation);
    if (chapter.colorScheme) get().setColorScheme(chapter.colorScheme);
    if (chapter.surfaceMode) get().setSurfaceMode(chapter.surfaceMode);
    if (chapter.thermalDisorder !== undefined) get().setThermalDisorder(chapter.thermalDisorder);

    const eng = get().engine;
    if (!eng) return;

    if (chapter.focusLigand) {
      eng.highlightResidueRange(null, false);
      eng.flyToLigand();
    } else if (chapter.focusResidueRange) {
      set({ highlightedRange: chapter.focusResidueRange });
      eng.highlightResidueRange(chapter.focusResidueRange, true);
    } else {
      set({ highlightedRange: null });
      eng.resetCamera(true, chapter.cameraDistanceFactor ?? 1.0);
    }
  },

  stopOdysseyTour: () => {
    set({ isTourActive: false });
  },

  setRightTab: (tab) => set({ rightTab: tab }),
  setLeftDockCollapsed: (collapsed) => set({ isLeftDockCollapsed: collapsed }),
  setRightDockCollapsed: (collapsed) => set({ isRightDockCollapsed: collapsed }),

  setSelectedChemblCompound: (chemblId) => {
    const curr = get().chemblProfile;
    if (!curr) return;
    set({
      chemblProfile: {
        ...curr,
        selectedCompoundId: chemblId,
      },
    });
  },

  setAtlasOpen: (open) => set({ isAtlasOpen: open }),
  setApiKeyModalOpen: (open) => set({ isApiKeyModalOpen: open }),
  setShortcutsOpen: (open) => set({ isShortcutsOpen: open }),

  setAttachVisionSnapshot: (attach) => set({ attachVisionSnapshot: attach }),

  sendCopilotPrompt: async (prompt) => {
    const trimmed = prompt.trim();
    if (!trimmed || get().isCopilotStreaming) return;

    const shouldCaptureVision = get().attachVisionSnapshot;
    const visionDataUrl = shouldCaptureVision ? (get().engine?.captureSnapshotDataUrl() ?? null) : null;

    const userMsg: CopilotMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: trimmed,
      timestamp: Date.now(),
      source: 'local_intelligence',
      attachedVisionSnapshot: Boolean(visionDataUrl),
    };

    const assistantId = `a-${Date.now() + 1}`;
    const placeholderMsg: CopilotMessage = {
      id: assistantId,
      role: 'assistant',
      content: 'Analyzing 3D coordinates & ChEMBL landscape...',
      timestamp: Date.now(),
      source: 'local_intelligence',
      isStreaming: true,
    };

    const prevHistory = get().copilotMessages.map((m) => ({
      role: m.role,
      content: m.content,
    }));

    set((s) => ({
      rightTab: 'copilot',
      isCopilotStreaming: true,
      copilotMessages: [...s.copilotMessages, userMsg, placeholderMsg],
    }));

    const state = get();
    const mission = ODYSSEY_MISSIONS.find((m) => m.id === state.activeMissionId) ?? null;

    const result = await streamCopilotResponse({
      userPrompt: trimmed,
      history: prevHistory,
      visionSnapshotDataUrl: visionDataUrl,
      context: {
        model: state.activeModel,
        mission,
        paeData: state.paeData,
        chemblProfile: state.chemblProfile,
        uniprotProfile: state.uniprotProfile,
        superposition: state.superpositionResult,
      },
      onToken: (partial) => {
        set((s) => ({
          copilotMessages: s.copilotMessages.map((m) =>
            m.id === assistantId ? { ...m, content: partial } : m,
          ),
        }));
      },
    });

    set((s) => ({
      isCopilotStreaming: false,
  attachVisionSnapshot: false,

  getShareableSceneUrl: () => {
    const s = get();
    const resSeq =
      s.selectedResidueIndex !== null && s.activeModel?.residues[s.selectedResidueIndex]
        ? s.activeModel.residues[s.selectedResidueIndex].resSeq
        : undefined;
    return syncBrowserUrl({
      missionId: s.activeMissionId ?? undefined,
      pdbId: s.activeMissionId ? undefined : s.activeModel?.pdbId,
      uniprotId: s.activeMissionId ? undefined : s.activeModel?.uniprotId,
      mode: s.isSuperposed ? 'superpose' : s.activeMode === 'upload' ? undefined : s.activeMode,
      representation: s.representation,
      colorScheme: s.colorScheme,
      surfaceMode: s.surfaceMode,
      showVariants: s.showVariantMarkers,
      focusResidue: resSeq,
    });
  },

  bootFromUrlOrDefault: async () => {
    const parsed =
      typeof window !== 'undefined' ? parseUrlSceneState(window.location.search) : {};

    if (parsed.showVariants !== undefined) {
      set({ showVariantMarkers: parsed.showVariants });
    }

    if (parsed.missionId && ODYSSEY_MISSIONS.some((m) => m.id === parsed.missionId)) {
      const baseMode = parsed.mode === 'alphafold' ? 'alphafold' : 'pdb';
      await get().loadMission(parsed.missionId, parsed.mode ? baseMode : undefined);
    } else if (parsed.pdbId || parsed.uniprotId) {
      await get().loadCustomAccession({
        pdbId: parsed.pdbId,
        uniprotId: parsed.uniprotId,
        preferSource: parsed.mode === 'alphafold' ? 'alphafold' : 'pdb',
      });
    } else {
      await get().loadMission(DEFAULT_MISSION_ID);
    }

    if (parsed.mode === 'superpose' && !get().isSuperposed) {
      await get().toggleSuperposition();
    }
    if (parsed.representation) {
      get().setRepresentation(parsed.representation);
    }
    if (parsed.colorScheme) {
      get().setColorScheme(parsed.colorScheme);
    }
    if (parsed.surfaceMode) {
      get().setSurfaceMode(parsed.surfaceMode);
    }
    if (parsed.focusResidue) {
      get().engine?.flyToResidue(parsed.focusResidue);
    }
    get().getShareableSceneUrl();
  },
      copilotMessages: s.copilotMessages.map((m) =>
        m.id === assistantId
          ? {
              ...m,
              content: result.finalText,
              actions: result.actions,
              source: result.source,
              isStreaming: false,
            }
          : m,
      ),
    }));
  },

  executeSceneCommand: async (cmd) => {
    switch (cmd.type) {
      case 'fly_to_residue':
        get().engine?.flyToResidue(cmd.resSeq, cmd.chainId);
        break;
      case 'highlight_range':
        get().highlightDomainRange([cmd.startRes, cmd.endRes], true);
        break;
      case 'focus_ligand':
        get().focusBoundLigand();
        break;
      case 'set_color_scheme':
        get().setColorScheme(cmd.scheme);
        break;
      case 'set_representation':
        get().setRepresentation(cmd.representation);
        break;
      case 'set_surface_mode':
        get().setSurfaceMode(cmd.surface);
        break;
      case 'toggle_superposition':
        await get().toggleSuperposition();
        break;
      case 'toggle_thermal_disorder':
        get().setThermalDisorder(cmd.enabled ?? !get().thermalDisorder);
        break;
      case 'reset_camera':
        get().resetCameraView();
        break;
    }
  },
}));
