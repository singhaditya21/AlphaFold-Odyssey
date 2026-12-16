import { AlertTriangle, Compass, GitCompare, Keyboard, Loader2, Ruler, Sparkles, Upload, X } from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ODYSSEY_MISSIONS } from '../data/missions';
import { MolecularUniverseEngine } from '../engine/MolecularUniverseEngine';
import { getPlddtColorHex } from '../engine/geometry/colorPalettes';
import { resolveClinicalVariantsOnModel } from '../services/variantResolver';
import { useOdysseyStore } from '../store/useOdysseyStore';
import type { Anchor3DLabelSpec, Projected3DLabel } from '../types/odyssey';

export const Viewport3D: React.FC = () => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [projectedLabels, setProjectedLabels] = useState<Projected3DLabel[]>([]);

  const engineRef = useOdysseyStore((s) => s.engine);
  const setEngine = useOdysseyStore((s) => s.setEngine);
  const setHoverInfo = useOdysseyStore((s) => s.setHoverInfo);
  const selectResidue = useOdysseyStore((s) => s.selectResidue);
  const recordMeasurePick = useOdysseyStore((s) => s.recordMeasurePick);
  const loadUploadedFile = useOdysseyStore((s) => s.loadUploadedFile);

  const activeModel = useOdysseyStore((s) => s.activeModel);
  const hoverInfo = useOdysseyStore((s) => s.hoverInfo);
  const isLoadingStructure = useOdysseyStore((s) => s.isLoadingStructure);
  const loadingStage = useOdysseyStore((s) => s.loadingStage);
  const warningBanner = useOdysseyStore((s) => s.warningBanner);
  const dismissWarning = useOdysseyStore((s) => s.dismissWarning);
  const isSuperposed = useOdysseyStore((s) => s.isSuperposed);
  const superpositionResult = useOdysseyStore((s) => s.superpositionResult);

  const measureMode = useOdysseyStore((s) => s.measureMode);
  const pendingMeasurePick = useOdysseyStore((s) => s.pendingMeasurePick);
  const measurements = useOdysseyStore((s) => s.measurements);
  const clearMeasurements = useOdysseyStore((s) => s.clearMeasurements);
  const toggleMeasureMode = useOdysseyStore((s) => s.toggleMeasureMode);
  const focusBoundLigand = useOdysseyStore((s) => s.focusBoundLigand);
  const isLeftDockCollapsed = useOdysseyStore((s) => s.isLeftDockCollapsed);
  const isRightDockCollapsed = useOdysseyStore((s) => s.isRightDockCollapsed);
  const activeMissionId = useOdysseyStore((s) => s.activeMissionId);
  const uniprotProfile = useOdysseyStore((s) => s.uniprotProfile);
  const show3DLabels = useOdysseyStore((s) => s.show3DLabels);
  const showVariantMarkers = useOdysseyStore((s) => s.showVariantMarkers);
  const isShortcutsOpen = useOdysseyStore((s) => s.isShortcutsOpen);
  const setShortcutsOpen = useOdysseyStore((s) => s.setShortcutsOpen);

  const primaryLigand =
    activeModel?.ligands.find((l) => l.id === activeModel.primaryLigandId) ??
    activeModel?.ligands[0] ??
    null;

  const resolvedVariants = useMemo(() => {
    const mission = ODYSSEY_MISSIONS.find((m) => m.id === activeMissionId) ?? null;
    return resolveClinicalVariantsOnModel({
      model: activeModel,
      mission,
      uniprotProfile,
    });
  }, [activeModel, activeMissionId, uniprotProfile]);

  useEffect(() => {
    engineRef?.setVariantMarkers(showVariantMarkers ? resolvedVariants.map((v) => v.position) : []);
  }, [engineRef, showVariantMarkers, resolvedVariants]);

  // Build 3D spatial anchor specs for bound ligand, key catalytic hotspots, and 3D laser-ruler midpoints
  const spatialAnchors = useMemo<Anchor3DLabelSpec[]>(() => {
    if (!activeModel) return [];
    const anchors: Anchor3DLabelSpec[] = [];
    const mission = ODYSSEY_MISSIONS.find((m) => m.id === activeMissionId);

    if (show3DLabels) {
      if (primaryLigand) {
        const drugTitle =
          mission && mission.ligandCode === primaryLigand.compId
            ? `${primaryLigand.compId} · ${mission.ligandName}`
            : `Ligand ${primaryLigand.compId}`;
        anchors.push({
          id: `lig-${primaryLigand.id}`,
          text: drugTitle,
          kind: 'ligand',
          position: primaryLigand.center,
        });
      }

      if (mission) {
        for (const kr of mission.keyResidues.slice(0, 4)) {
          const res = activeModel.residues.find((r) => r.resSeq === kr.resSeq);
          if (res) {
            anchors.push({
              id: `hot-${res.chainId}-${res.resSeq}`,
              text: `${res.resName} ${res.resSeq}`,
              kind: 'hotspot',
              position: res.center,
              resSeq: res.resSeq,
            });
          }
        }
      } else {
        for (const ix of activeModel.interactions.slice(0, 3)) {
          const res = activeModel.residues[ix.residueIndex];
          if (res && !anchors.some((a) => a.resSeq === res.resSeq)) {
            anchors.push({
              id: `ix-${res.chainId}-${res.resSeq}`,
              text: `${res.resName} ${res.resSeq}`,
              kind: 'hotspot',
              position: res.center,
              resSeq: res.resSeq,
            });
          }
        }
      }
    }

    for (const m of measurements) {
      anchors.push({
        id: `meas-${m.id}`,
        text: `${m.distance} Å`,
        kind: 'measurement',
        position: {
          x: (m.posA.x + m.posB.x) * 0.5,
          y: (m.posA.y + m.posB.y) * 0.5,
          z: (m.posA.z + m.posB.z) * 0.5,
        },
      });
    }

    if (showVariantMarkers) {
      for (const rv of resolvedVariants) {
        // Replace or enrich existing hotspot pin at same residue with explicit mutation badge
        const existingIdx = anchors.findIndex((a) => a.resSeq === rv.matchedResSeq);
        const variantPin: Anchor3DLabelSpec = {
          id: `var-${rv.site.mutation}-${rv.matchedResSeq}`,
          text: `⚠ ${rv.site.mutation}`,
          kind: 'measurement',
          position: rv.position,
          resSeq: rv.matchedResSeq,
        };
        if (existingIdx >= 0) {
          anchors[existingIdx] = variantPin;
        } else {
          anchors.push(variantPin);
        }
      }
    }

    return anchors;
  }, [activeModel, activeMissionId, primaryLigand, show3DLabels, measurements, showVariantMarkers, resolvedVariants]);

  useEffect(() => {
    engineRef?.setSpatialAnchors(spatialAnchors);
  }, [engineRef, spatialAnchors]);

  const safeZoneStyle: React.CSSProperties = {
    left: isLeftDockCollapsed ? 64 : 268,
    right: isRightDockCollapsed ? 64 : 412,
  };

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const engine = new MolecularUniverseEngine(el, {
      onHover: (info) => setHoverInfo(info),
      onSelectResidue: (residueIndex) => selectResidue(residueIndex, false),
      onMeasurePick: (pick) => recordMeasurePick(pick),
      onProjectLabels: (labels) => setProjectedLabels(labels),
    });

    setEngine(engine);

    return () => {
      setEngine(null);
      engine.dispose();
    };
  }, [setEngine, setHoverInfo, selectResidue, recordMeasurePick]);

  const handleDrop = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      setIsDraggingFile(false);
      const file = e.dataTransfer.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          loadUploadedFile(file.name, reader.result);
        }
      };
      reader.readAsText(file);
    },
    [loadUploadedFile],
  );

  const hexToCss = (hex: number) => `#${hex.toString(16).padStart(6, '0')}`;

  return (
    <div
      className="relative w-full h-full select-none overflow-hidden"
      onDragOver={(e) => {
        e.preventDefault();
        setIsDraggingFile(true);
      }}
      onDragLeave={() => setIsDraggingFile(false)}
      onDrop={handleDrop}
    >
      {/* Full-bleed WebGL2 Canvas Mount */}
      <div ref={containerRef} className="w-full h-full" />

      {/* Projected 3D Spatial Callout Pins (Ligand, Functional Hotspots & Laser Ruler Distances) */}
      <div className="pointer-events-none absolute inset-0 z-15 overflow-hidden">
        {projectedLabels
          .filter((lbl) => lbl.visible)
          .map((lbl) => (
            <button
              key={lbl.id}
              type="button"
              onClick={() => {
                if (lbl.kind === 'ligand') focusBoundLigand();
                else if (lbl.resSeq !== undefined) engineRef?.flyToResidue(lbl.resSeq);
              }}
              style={{
                transform: `translate3d(${lbl.screenX}px, ${lbl.screenY}px, 0) translate(-50%, -120%)`,
              }}
              className={`pointer-events-auto absolute left-0 top-0 px-2 py-0.5 rounded-full text-[10px] font-mono-code font-medium backdrop-blur-md border shadow-md flex items-center gap-1 transition hover:scale-105 cursor-pointer ${
                lbl.kind === 'ligand'
                  ? 'bg-amber-950/80 border-amber-400/60 text-amber-200'
                  : lbl.kind === 'measurement'
                    ? 'bg-rose-950/85 border-rose-400/60 text-rose-200'
                    : 'bg-slate-950/75 border-cyan-400/45 text-cyan-200'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  lbl.kind === 'ligand'
                    ? 'bg-amber-400'
                    : lbl.kind === 'measurement'
                      ? 'bg-rose-400'
                      : 'bg-cyan-400'
                }`}
              />
              <span>{lbl.text}</span>
            </button>
          ))}
      </div>

      {/* Top-Center Live Structural Telemetry HUD Pill (bounded within center safe zone between docks) */}
      {activeModel && (
        <div
          style={safeZoneStyle}
          className="pointer-events-none absolute top-[68px] z-20 flex flex-col items-center gap-1.5 px-2"
        >
          <div className="pointer-events-auto glass-pill rounded-full px-3.5 py-1.5 flex items-center gap-2.5 text-xs shadow-lg max-w-full overflow-hidden">
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-mono-code font-semibold uppercase tracking-wider shrink-0 ${
                activeModel.source === 'alphafold'
                  ? 'bg-blue-500/25 text-blue-300 border border-blue-400/40'
                  : activeModel.source === 'pdb'
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                    : 'bg-amber-500/20 text-amber-300 border border-amber-400/40'
              }`}
            >
              {activeModel.source === 'alphafold'
                ? `AlphaFold · ${activeModel.uniprotId ?? activeModel.id}`
                : activeModel.source === 'pdb'
                  ? `RCSB PDB · ${activeModel.pdbId ?? activeModel.id}`
                  : `Custom · ${activeModel.id}`}
            </span>

            <span className="font-medium text-slate-100 truncate min-w-0">
              {activeModel.title}
            </span>

            <span className="hidden xl:inline text-slate-400 font-mono-code text-[11px] shrink-0">
              {activeModel.residues.length} aa · {activeModel.atoms.length.toLocaleString()} atoms
              {activeModel.resolution ? ` · ${activeModel.resolution.toFixed(2)} Å` : ''}
            </span>

            {primaryLigand && (
              <button
                type="button"
                onClick={focusBoundLigand}
                className="px-2 py-0.5 rounded-full text-[10px] font-mono-code bg-amber-500/20 hover:bg-amber-500/35 text-amber-300 border border-amber-400/40 transition cursor-pointer flex items-center gap-1 shrink-0"
                title="Fly 3D camera to bound ligand pocket"
              >
                <Compass className="w-3 h-3" />
                Ligand {primaryLigand.compId}
              </button>
            )}
          </div>

          {/* Kabsch 3D Superposition RMSD Readout */}
          {isSuperposed && superpositionResult && (
            <div className="pointer-events-auto glass-pill rounded-full px-3.5 py-1 flex items-center gap-2 text-[11px] border-violet-400/40 bg-violet-950/65 text-violet-200 shadow-lg max-w-full overflow-hidden">
              <GitCompare className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
              <span className="truncate">
                Kabsch SVD: <strong className="font-mono-code text-cyan-300">RMSD {superpositionResult.rmsd} Å</strong> ({superpositionResult.alignedResidueCount} Cα · Solid PDB / Cyan AF)
              </span>
            </div>
          )}

          {/* Warning / Isoform / Fallback Banner */}
          {warningBanner && (
            <div className="pointer-events-auto glass-pill rounded-lg px-3.5 py-1.5 flex items-center gap-2 text-xs border-amber-400/45 bg-amber-950/75 text-amber-200 max-w-xl">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span className="truncate">{warningBanner}</span>
              <button
                type="button"
                onClick={dismissWarning}
                className="text-amber-300 hover:text-white ml-1 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      )}

      {/* 3D Laser Distance Ruler HUD Strip */}
      {(measureMode || measurements.length > 0) && (
        <div
          style={safeZoneStyle}
          className="pointer-events-none absolute bottom-[82px] z-20 flex justify-center px-2"
        >
          <div className="pointer-events-auto glass-panel rounded-xl px-3.5 py-2 flex flex-wrap items-center gap-2.5 text-xs max-w-full">
            <div className="flex items-center gap-1.5 text-cyan-300 font-medium">
              <Ruler className="w-3.5 h-3.5" />
              <span>3D Laser Ruler</span>
            </div>
            {measureMode && (
              <span className="text-slate-300 text-[11px]">
                {pendingMeasurePick
                  ? `Origin: ${pendingMeasurePick.label} → click 2nd atom/residue`
                  : 'Click any atom or residue to set Point A'}
              </span>
            )}
            {measurements.map((m) => (
              <span
                key={m.id}
                className="px-2 py-0.5 rounded bg-slate-900/90 border border-cyan-500/35 font-mono-code text-[11px] text-cyan-200"
              >
                {m.labelA} ↔ {m.labelB}: <strong>{m.distance} Å</strong>
              </span>
            ))}
            {measurements.length > 0 && (
              <button
                type="button"
                onClick={clearMeasurements}
                className="text-[11px] text-rose-300 hover:text-rose-200 cursor-pointer"
              >
                Clear
              </button>
            )}
            {measureMode && (
              <button
                type="button"
                onClick={toggleMeasureMode}
                className="text-[11px] text-slate-400 hover:text-white cursor-pointer"
              >
                Done
              </button>
            )}
          </div>
        </div>
      )}

      {/* Live 3D Raycast Hover Inspection Tooltip */}
      {hoverInfo && (
        <div
          className="pointer-events-none absolute z-30 glass-panel rounded-xl px-3 py-2 text-xs shadow-2xl border-cyan-400/30 min-w-[175px]"
          style={{
            left: Math.min(window.innerWidth - 220, hoverInfo.screenX + 16),
            top: Math.max(70, hoverInfo.screenY - 18),
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-display font-bold text-slate-100">
              {hoverInfo.isLigand
                ? `Ligand ${hoverInfo.resName}`
                : `${hoverInfo.resName} ${hoverInfo.resSeq}`}
            </span>
            <span className="px-1.5 py-0.5 rounded bg-slate-800 font-mono-code text-[10px] text-cyan-300">
              Chain {hoverInfo.chainId}
            </span>
          </div>

          <div className="mt-1 flex items-center gap-2 text-[11px] text-slate-300">
            {hoverInfo.atomName && (
              <span className="font-mono-code text-amber-300">
                Atom {hoverInfo.atomName} ({hoverInfo.element})
              </span>
            )}
            <span className="capitalize text-slate-400">{hoverInfo.secondaryStructure}</span>
          </div>

          {!hoverInfo.isLigand && (
            <div className="mt-1 flex items-center justify-between text-[11px]">
              <span className="flex items-center gap-1.5 text-slate-300 font-mono-code">
                <span
                  className="w-2 h-2 rounded-full inline-block"
                  style={{
                    backgroundColor: hexToCss(
                      getPlddtColorHex(
                        activeModel?.source === 'pdb'
                          ? Math.max(35, Math.min(96, 108 - hoverInfo.plddt * 1.1))
                          : hoverInfo.plddt,
                      ),
                    ),
                  }}
                />
                {activeModel?.source === 'alphafold' ? 'pLDDT' : 'B-Fac'}: {hoverInfo.plddt.toFixed(1)}
              </span>

              {hoverInfo.isPocket && (
                <span className="px-1.5 py-0.2 rounded bg-emerald-500/20 text-emerald-300 text-[10px] font-mono-code border border-emerald-400/30">
                  Pocket
                </span>
              )}
            </div>
          )}
        </div>
      )}

      {/* Non-blocking Cinematic Loading Portal */}
      {isLoadingStructure && (
        <div className="absolute inset-0 z-30 bg-slate-950/45 backdrop-blur-xs flex items-center justify-center pointer-events-none">
          <div className="glass-panel rounded-2xl px-6 py-4 flex items-center gap-3.5 border-cyan-400/30">
            <Loader2 className="w-5 h-5 text-cyan-400 animate-spin" />
            <div>
              <div className="text-xs font-display font-semibold text-cyan-200 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                Synthesizing 3D Molecular Coordinates
              </div>
              <div className="text-[11px] text-slate-300 font-mono-code mt-0.5">{loadingStage}</div>
            </div>
          </div>
        </div>
      )}

      {/* Drag & Drop File Portal */}
      {isDraggingFile && (
        <div className="absolute inset-0 z-40 bg-cyan-950/65 backdrop-blur-md border-2 border-dashed border-cyan-400 flex items-center justify-center">
          <div className="text-center space-y-2">
            <Upload className="w-10 h-10 text-cyan-300 mx-auto animate-bounce" />
            <div className="font-display text-lg font-bold text-white">
              Drop .PDB or .mmCIF Coordinate File
            </div>
            <div className="text-xs text-cyan-200">
              Instant local WebGL2 ribbon, pocket & surface rendering
            </div>
          </div>
        </div>
      )}

      {/* Scientist Keyboard Shortcuts Overlay Modal */}
      {isShortcutsOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="glass-panel rounded-2xl w-full max-w-md p-5 space-y-3.5 border-cyan-400/35 shadow-2xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Keyboard className="w-4 h-4 text-cyan-400" />
                <h3 className="font-display text-sm font-bold text-white">
                  3D Navigation & Scientist Shortcuts
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShortcutsOpen(false)}
                className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-1.5 text-xs">
              {[
                ['A', 'Open 28-Molecule Universe Atlas & Live DB Search'],
                ['L', 'Fly 3D camera to bound drug / binding pocket'],
                ['S', 'Toggle Kabsch 3D Superposition (AlphaFold ↔ PDB)'],
                ['R', 'Reset 3D camera & clear domain spotlight'],
                ['M', 'Toggle 3D Laser Distance Ruler'],
                ['D', 'Toggle pLDDT Thermal Disorder GLSL motion'],
                ['B', 'Toggle floating 3D Spatial Callout Labels'],
                ['V', 'Toggle Clinical / Oncology Variant 3D Markers'],
                ['Space', 'Toggle turntable orbital auto-rotation'],
                ['?', 'Show / hide this keyboard shortcuts guide'],
              ].map(([key, desc]) => (
                <div
                  key={key}
                  className="flex items-center justify-between rounded-lg bg-slate-900/75 px-3 py-1.5 border border-slate-800"
                >
                  <span className="text-slate-300">{desc}</span>
                  <kbd className="px-2 py-0.5 rounded bg-slate-950 border border-cyan-500/35 font-mono-code text-[11px] text-cyan-300">
                    {key}
                  </kbd>
                </div>
              ))}
            </div>

            <div className="text-[11px] text-slate-400 pt-1">
              Mouse / Trackpad: <strong>Left-drag</strong> orbit · <strong>Scroll</strong> zoom · <strong>Right-drag</strong> pan · <strong>Click residue/pin</strong> inspect & fly.
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
