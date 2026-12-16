import {
  Activity,
  Atom,
  ChevronLeft,
  ChevronRight,
  Crosshair,
  Eye,
  Layers,
  Palette,
  RotateCcw,
  RotateCw,
  Ruler,
  ShieldAlert,
  Sliders,
  Sparkles,
  Tag,
  Waves,
} from 'lucide-react';
import React from 'react';
import { useOdysseyStore } from '../store/useOdysseyStore';
import type { ColorScheme, QualityPreset, RenderRepresentation, SurfaceMode } from '../types/odyssey';

const REPRESENTATIONS: Array<{ id: RenderRepresentation; label: string }> = [
  { id: 'cartoon', label: 'Cartoon Ribbon' },
  { id: 'pocket_focus', label: 'Pocket + Sidechains' },
  { id: 'ball_and_stick', label: 'Ball & Stick' },
  { id: 'spacefill', label: 'Spacefill (vdW)' },
  { id: 'backbone_trace', label: 'Backbone Tube' },
];

const COLOR_SCHEMES: Array<{ id: ColorScheme; label: string }> = [
  { id: 'plddt', label: 'AlphaFold pLDDT' },
  { id: 'secondary_structure', label: 'Secondary Structure' },
  { id: 'pocket_spotlight', label: 'Pocket Spotlight' },
  { id: 'rmsd_deviation', label: 'ΔCα Shift (Superpose)' },
  { id: 'hydrophobicity', label: 'Hydrophobicity' },
  { id: 'chain', label: 'Chain Architecture' },
  { id: 'element', label: 'CPK Element' },
  { id: 'bfactor', label: 'B-Factor Mobility' },
];

const SURFACE_MODES: Array<{ id: SurfaceMode; label: string }> = [
  { id: 'none', label: 'Off' },
  { id: 'pocket_hologram', label: 'Pocket Hologram' },
  { id: 'full_electrostatic', label: 'Electrostatic' },
  { id: 'full_plddt', label: 'pLDDT Surface' },
];

export const LeftControlDock: React.FC = () => {
  const collapsed = useOdysseyStore((s) => s.isLeftDockCollapsed);
  const setCollapsed = useOdysseyStore((s) => s.setLeftDockCollapsed);

  const representation = useOdysseyStore((s) => s.representation);
  const colorScheme = useOdysseyStore((s) => s.colorScheme);
  const surfaceMode = useOdysseyStore((s) => s.surfaceMode);
  const qualityPreset = useOdysseyStore((s) => s.qualityPreset);
  const showInteractions = useOdysseyStore((s) => s.showInteractions);
  const show3DLabels = useOdysseyStore((s) => s.show3DLabels);
  const showVariantMarkers = useOdysseyStore((s) => s.showVariantMarkers);
  const thermalDisorder = useOdysseyStore((s) => s.thermalDisorder);
  const signalWave = useOdysseyStore((s) => s.signalWave);
  const autoRotate = useOdysseyStore((s) => s.autoRotate);
  const measureMode = useOdysseyStore((s) => s.measureMode);
  const activeModel = useOdysseyStore((s) => s.activeModel);

  const setRepresentation = useOdysseyStore((s) => s.setRepresentation);
  const setColorScheme = useOdysseyStore((s) => s.setColorScheme);
  const setSurfaceMode = useOdysseyStore((s) => s.setSurfaceMode);
  const setQualityPreset = useOdysseyStore((s) => s.setQualityPreset);
  const setShowInteractions = useOdysseyStore((s) => s.setShowInteractions);
  const setShow3DLabels = useOdysseyStore((s) => s.setShow3DLabels);
  const setShowVariantMarkers = useOdysseyStore((s) => s.setShowVariantMarkers);
  const setThermalDisorder = useOdysseyStore((s) => s.setThermalDisorder);
  const setSignalWave = useOdysseyStore((s) => s.setSignalWave);
  const setAutoRotate = useOdysseyStore((s) => s.setAutoRotate);
  const toggleMeasureMode = useOdysseyStore((s) => s.toggleMeasureMode);
  const focusBoundLigand = useOdysseyStore((s) => s.focusBoundLigand);
  const resetCameraView = useOdysseyStore((s) => s.resetCameraView);

  if (collapsed) {
    return (
      <div className="absolute left-3 top-[74px] z-20">
        <button
          type="button"
          onClick={() => setCollapsed(false)}
          className="glass-panel rounded-xl p-2.5 text-slate-300 hover:text-cyan-300 transition flex items-center gap-1.5 text-xs cursor-pointer"
          title="Expand 3D Shader & Geometry Controls"
        >
          <Sliders className="w-4 h-4 text-cyan-400" />
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  }

  return (
    <aside className="absolute left-3 top-[74px] bottom-[76px] z-20 w-[248px] glass-panel rounded-2xl p-3.5 flex flex-col justify-between overflow-y-auto">
      <div className="space-y-4">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-display font-bold text-slate-100 uppercase tracking-wider">
            <Sliders className="w-3.5 h-3.5 text-cyan-400" />
            <span>3D & GLSL Controls</span>
          </div>
          <button
            type="button"
            onClick={() => setCollapsed(true)}
            className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800/70 cursor-pointer"
            title="Collapse panel"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
        </div>

        {/* Representation */}
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-400">
            <Atom className="w-3.5 h-3.5 text-cyan-400" />
            <span>Molecular Geometry</span>
          </div>
          <div className="grid grid-cols-1 gap-1">
            {REPRESENTATIONS.map((rep) => (
              <button
                key={rep.id}
                type="button"
                onClick={() => setRepresentation(rep.id)}
                className={`text-left px-2.5 py-1.5 rounded-lg text-xs transition cursor-pointer ${
                  representation === rep.id
                    ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/40 font-medium'
                    : 'text-slate-300 hover:bg-slate-800/65 border border-transparent'
                }`}
              >
                {rep.label}
              </button>
            ))}
          </div>
        </div>

        {/* Scientific Color Scheme */}
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-400">
            <Palette className="w-3.5 h-3.5 text-indigo-400" />
            <span>Color Mapping</span>
          </div>
          <div className="grid grid-cols-1 gap-1">
            {COLOR_SCHEMES.map((cs) => (
              <button
                key={cs.id}
                type="button"
                onClick={() => setColorScheme(cs.id)}
                className={`text-left px-2.5 py-1.5 rounded-lg text-xs transition cursor-pointer ${
                  colorScheme === cs.id
                    ? 'bg-indigo-500/25 text-indigo-200 border border-indigo-400/45 font-medium'
                    : 'text-slate-300 hover:bg-slate-800/65 border border-transparent'
                }`}
              >
                {cs.label}
              </button>
            ))}
          </div>

          {/* Dynamic Color Legend */}
          {colorScheme === 'plddt' && (
            <div className="pt-1 grid grid-cols-2 gap-1 text-[10px] font-mono-code text-slate-300">
              <span className="flex items-center gap-1">
                <i className="w-2 h-2 rounded-full bg-[#1d63ed] inline-block" /> &gt;90 Very High
              </span>
              <span className="flex items-center gap-1">
                <i className="w-2 h-2 rounded-full bg-[#65cbf3] inline-block" /> 70–90 Conf.
              </span>
              <span className="flex items-center gap-1">
                <i className="w-2 h-2 rounded-full bg-[#ffdb13] inline-block" /> 50–70 Low
              </span>
              <span className="flex items-center gap-1">
                <i className="w-2 h-2 rounded-full bg-[#ff7d45] inline-block" /> &lt;50 Disorder
              </span>
            </div>
          )}
          {colorScheme === 'secondary_structure' && (
            <div className="pt-1 flex items-center justify-between text-[10px] font-mono-code text-slate-300">
              <span className="flex items-center gap-1">
                <i className="w-2 h-2 rounded-full bg-rose-500 inline-block" /> α-Helix
              </span>
              <span className="flex items-center gap-1">
                <i className="w-2 h-2 rounded-full bg-sky-400 inline-block" /> β-Sheet
              </span>
              <span className="flex items-center gap-1">
                <i className="w-2 h-2 rounded-full bg-slate-400 inline-block" /> Coil
              </span>
            </div>
          )}
          {colorScheme === 'rmsd_deviation' && (
            <div className="pt-1 flex items-center justify-between text-[10px] font-mono-code text-slate-300">
              <span className="flex items-center gap-1">
                <i className="w-2 h-2 rounded-full bg-[#1d63ed] inline-block" /> &lt;1.2Å Rigid
              </span>
              <span className="flex items-center gap-1">
                <i className="w-2 h-2 rounded-full bg-amber-400 inline-block" /> 1.2–3Å
              </span>
              <span className="flex items-center gap-1">
                <i className="w-2 h-2 rounded-full bg-rose-500 inline-block" /> &gt;3Å Shift
              </span>
            </div>
          )}
        </div>

        {/* Holographic GLSL Surface */}
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-400">
            <Layers className="w-3.5 h-3.5 text-emerald-400" />
            <span>Holographic GLSL Surface</span>
          </div>
          <div className="grid grid-cols-2 gap-1">
            {SURFACE_MODES.map((sm) => (
              <button
                key={sm.id}
                type="button"
                onClick={() => setSurfaceMode(sm.id)}
                className={`px-2 py-1.5 rounded-lg text-[11px] transition cursor-pointer ${
                  surfaceMode === sm.id
                    ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/45 font-medium'
                    : 'bg-slate-900/60 text-slate-300 hover:bg-slate-800/70 border border-slate-800'
                }`}
              >
                {sm.label}
              </button>
            ))}
          </div>
        </div>

        {/* Custom GLSL Shader & Physics Toggles */}
        <div className="space-y-1.5 pt-1 border-t border-slate-800/80">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-400">
            <Sparkles className="w-3.5 h-3.5 text-amber-400" />
            <span>Shader & Scene Dynamics</span>
          </div>

          <label className="flex items-center justify-between text-xs text-slate-300 py-1 cursor-pointer">
            <span className="flex items-center gap-1.5">
              <Eye className="w-3.5 h-3.5 text-cyan-400" />
              Interaction Beams
            </span>
            <input
              type="checkbox"
              checked={showInteractions}
              onChange={(e) => setShowInteractions(e.target.checked)}
              className="accent-cyan-400 cursor-pointer"
            />
          </label>

          <label className="flex items-center justify-between text-xs text-slate-300 py-1 cursor-pointer">
            <span className="flex items-center gap-1.5" title="Floating 3D pins on bound ligand & hotspot residues">
              <Tag className="w-3.5 h-3.5 text-emerald-400" />
              3D Spatial Labels
            </span>
            <input
              type="checkbox"
              checked={show3DLabels}
              onChange={(e) => setShow3DLabels(e.target.checked)}
              className="accent-emerald-400 cursor-pointer"
            />
          </label>

          <label className="flex items-center justify-between text-xs text-slate-300 py-1 cursor-pointer">
            <span className="flex items-center gap-1.5" title="Clinical oncology & drug-resistance variant 3D markers (V)">
              <ShieldAlert className="w-3.5 h-3.5 text-rose-400" />
              Disease Variants
            </span>
            <input
              type="checkbox"
              checked={showVariantMarkers}
              onChange={(e) => setShowVariantMarkers(e.target.checked)}
              className="accent-rose-400 cursor-pointer"
            />
          </label>

          <label className="flex items-center justify-between text-xs text-slate-300 py-1 cursor-pointer">
            <span className="flex items-center gap-1.5" title="Vertex shader scales thermal motion by (100 - pLDDT)">
              <Activity className="w-3.5 h-3.5 text-amber-400" />
              Thermal Disorder
            </span>
            <input
              type="checkbox"
              checked={thermalDisorder}
              onChange={(e) => setThermalDisorder(e.target.checked)}
              className="accent-amber-400 cursor-pointer"
            />
          </label>

          <label className="flex items-center justify-between text-xs text-slate-300 py-1 cursor-pointer">
            <span className="flex items-center gap-1.5">
              <Waves className="w-3.5 h-3.5 text-sky-400" />
              Sequence Pulse Wave
            </span>
            <input
              type="checkbox"
              checked={signalWave}
              onChange={(e) => setSignalWave(e.target.checked)}
              className="accent-sky-400 cursor-pointer"
            />
          </label>

          <label className="flex items-center justify-between text-xs text-slate-300 py-1 cursor-pointer">
            <span className="flex items-center gap-1.5">
              <RotateCw className="w-3.5 h-3.5 text-indigo-400" />
              Auto-Rotate Orbit
            </span>
            <input
              type="checkbox"
              checked={autoRotate}
              onChange={(e) => setAutoRotate(e.target.checked)}
              className="accent-indigo-400 cursor-pointer"
            />
          </label>
        </div>
      </div>

      {/* Camera & Measurement Footer */}
      <div className="space-y-2 pt-3 border-t border-slate-800/80 mt-3">
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={focusBoundLigand}
            disabled={!activeModel}
            className="px-2 py-1.5 rounded-lg text-[11px] bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/35 text-amber-200 flex items-center justify-center gap-1 transition cursor-pointer"
          >
            <Crosshair className="w-3.5 h-3.5" />
            <span>Pocket</span>
          </button>

          <button
            type="button"
            onClick={resetCameraView}
            className="px-2 py-1.5 rounded-lg text-[11px] bg-slate-800/80 hover:bg-slate-700/80 border border-slate-700 text-slate-200 flex items-center justify-center gap-1 transition cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset</span>
          </button>
        </div>

        <button
          type="button"
          onClick={toggleMeasureMode}
          className={`w-full px-2.5 py-1.5 rounded-lg text-xs flex items-center justify-center gap-1.5 transition border cursor-pointer ${
            measureMode
              ? 'bg-rose-500/25 border-rose-400 text-rose-200 font-medium'
              : 'bg-slate-900/70 border-slate-700/80 text-slate-300 hover:border-cyan-400/40'
          }`}
        >
          <Ruler className="w-3.5 h-3.5" />
          <span>{measureMode ? 'Measuring Distance (Active)' : '3D Laser Distance Ruler'}</span>
        </button>

        {/* Render Quality Tier */}
        <div className="flex items-center justify-between text-[10px] text-slate-400 pt-0.5">
          <span>Post-FX Bloom</span>
          <div className="flex rounded-md overflow-hidden border border-slate-800">
            {(['ultra', 'balanced', 'performance'] as QualityPreset[]).map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => setQualityPreset(q)}
                className={`px-1.5 py-0.5 capitalize cursor-pointer ${
                  qualityPreset === q ? 'bg-cyan-500/30 text-cyan-200' : 'bg-slate-900 text-slate-500'
                }`}
              >
                {q === 'performance' ? 'Perf' : q}
              </button>
            ))}
          </div>
        </div>
      </div>
    </aside>
  );
};
