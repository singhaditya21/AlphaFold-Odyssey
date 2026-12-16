import { AlertTriangle, Compass, GitCompare, Loader2, Ruler, Sparkles, Upload, X } from 'lucide-react';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { MolecularUniverseEngine } from '../engine/MolecularUniverseEngine';
import { getPlddtColorHex } from '../engine/geometry/colorPalettes';
import { useOdysseyStore } from '../store/useOdysseyStore';

export const Viewport3D: React.FC = () => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);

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

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const engine = new MolecularUniverseEngine(el, {
      onHover: (info) => setHoverInfo(info),
      onSelectResidue: (residueIndex) => selectResidue(residueIndex, false),
      onMeasurePick: (pick) => recordMeasurePick(pick),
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

      {/* Top-Center Live Structural Telemetry HUD Pill */}
      {activeModel && (
        <div className="pointer-events-none absolute top-[68px] left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-2 max-w-[90vw]">
          <div className="pointer-events-auto glass-pill rounded-full px-4 py-1.5 flex items-center gap-3 text-xs shadow-lg">
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-mono-code font-semibold uppercase tracking-wider ${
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

            <span className="font-medium text-slate-100 truncate max-w-[260px] sm:max-w-[380px]">
              {activeModel.title}
            </span>

            <span className="hidden md:inline text-slate-400 font-mono-code text-[11px]">
              {activeModel.residues.length} aa · {activeModel.atoms.length.toLocaleString()} atoms
              {activeModel.resolution ? ` · ${activeModel.resolution.toFixed(2)} Å` : ''}
            </span>

            {activeModel.ligands.length > 0 && (
              <button
                type="button"
                onClick={focusBoundLigand}
                className="px-2 py-0.5 rounded-full text-[10px] font-mono-code bg-amber-500/20 hover:bg-amber-500/35 text-amber-300 border border-amber-400/40 transition cursor-pointer flex items-center gap-1"
                title="Fly 3D camera to bound ligand pocket"
              >
                <Compass className="w-3 h-3" />
                Ligand {activeModel.ligands[0].compId}
              </button>
            )}
          </div>

          {/* Kabsch 3D Superposition RMSD Readout */}
          {isSuperposed && superpositionResult && (
            <div className="pointer-events-auto glass-pill rounded-full px-3.5 py-1 flex items-center gap-2 text-[11px] border-violet-400/40 bg-violet-950/65 text-violet-200 shadow-lg">
              <GitCompare className="w-3.5 h-3.5 text-cyan-300" />
              <span>
                Kabsch SVD Alignment: <strong className="font-mono-code text-cyan-300">RMSD {superpositionResult.rmsd} Å</strong> across{' '}
                <strong className="font-mono-code">{superpositionResult.alignedResidueCount}</strong> Cα residues
              </span>
              <span className="text-[10px] text-slate-300">(Solid = Holo PDB · Cyan Ghost = AlphaFold)</span>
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
        <div className="absolute bottom-[92px] left-1/2 -translate-x-1/2 z-20 glass-panel rounded-xl px-3.5 py-2 flex items-center gap-3 text-xs">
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
    </div>
  );
};
