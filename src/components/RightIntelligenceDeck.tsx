import {
  AlertTriangle,
  Bot,
  Camera,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FlaskConical,
  GitCompare,
  KeyRound,
  Layers,
  Loader2,
  Palette,
  Send,
  ShieldAlert,
  Sparkles,
  Target,
} from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ODYSSEY_MISSIONS } from '../data/missions';
import { getStoredGeminiApiKey } from '../services/geminiCopilot';
import { resolveClinicalVariantsOnModel } from '../services/variantResolver';
import { useOdysseyStore } from '../store/useOdysseyStore';
import { LipinskiRadarChart } from './LipinskiRadarChart';
import { PaeHeatmapCanvas } from './PaeHeatmapCanvas';

function renderInlineMarkdown(line: string): React.ReactNode[] {
  const parts = line.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={idx} className="text-white font-semibold">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('*') && part.endsWith('*')) {
      return (
        <em key={idx} className="text-cyan-200/90 italic">
          {part.slice(1, -1)}
        </em>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function FormattedCopilotText({ text }: { text: string }) {
  const lines = text.split('\n');
  return (
    <div className="space-y-1.5 text-xs text-slate-200 leading-relaxed">
      {lines.map((raw, i) => {
        const line = raw.trim();
        if (!line) return <div key={i} className="h-1" />;
        if (line.startsWith('### ')) {
          return (
            <div key={i} className="font-display font-bold text-cyan-300 text-xs pt-1">
              {line.slice(4)}
            </div>
          );
        }
        if (line.startsWith('- ')) {
          return (
            <div key={i} className="flex items-start gap-1.5 pl-1">
              <span className="text-cyan-400 mt-0.5">•</span>
              <span>{renderInlineMarkdown(line.slice(2))}</span>
            </div>
          );
        }
        return <p key={i}>{renderInlineMarkdown(line)}</p>;
      })}
    </div>
  );
}

const QUICK_PROMPTS = [
  'Explain drug binding pocket interactions',
  'Analyze pLDDT confidence & disordered regions',
  'Compare AlphaFold vs. Holo PDB conformation',
  'Summarize ChEMBL clinical drugs & SAR',
];

export const RightIntelligenceDeck: React.FC = () => {
  const collapsed = useOdysseyStore((s) => s.isRightDockCollapsed);
  const setCollapsed = useOdysseyStore((s) => s.setRightDockCollapsed);
  const [inputPrompt, setInputPrompt] = useState('');
  const chatBottomRef = useRef<HTMLDivElement | null>(null);

  const rightTab = useOdysseyStore((s) => s.rightTab);
  const setRightTab = useOdysseyStore((s) => s.setRightTab);

  const activeMissionId = useOdysseyStore((s) => s.activeMissionId);
  const activeModel = useOdysseyStore((s) => s.activeModel);
  const isSuperposed = useOdysseyStore((s) => s.isSuperposed);
  const superpositionResult = useOdysseyStore((s) => s.superpositionResult);
  const paeData = useOdysseyStore((s) => s.paeData);
  const isLoadingPae = useOdysseyStore((s) => s.isLoadingPae);
  const highlightedRange = useOdysseyStore((s) => s.highlightedRange);
  const highlightDomainRange = useOdysseyStore((s) => s.highlightDomainRange);

  const chemblProfile = useOdysseyStore((s) => s.chemblProfile);
  const isLoadingChembl = useOdysseyStore((s) => s.isLoadingChembl);
  const setSelectedChemblCompound = useOdysseyStore((s) => s.setSelectedChemblCompound);
  const uniprotProfile = useOdysseyStore((s) => s.uniprotProfile);

  const copilotMessages = useOdysseyStore((s) => s.copilotMessages);
  const isCopilotStreaming = useOdysseyStore((s) => s.isCopilotStreaming);
  const attachVisionSnapshot = useOdysseyStore((s) => s.attachVisionSnapshot);
  const setAttachVisionSnapshot = useOdysseyStore((s) => s.setAttachVisionSnapshot);
  const sendCopilotPrompt = useOdysseyStore((s) => s.sendCopilotPrompt);
  const executeSceneCommand = useOdysseyStore((s) => s.executeSceneCommand);
  const setApiKeyModalOpen = useOdysseyStore((s) => s.setApiKeyModalOpen);
  const colorScheme = useOdysseyStore((s) => s.colorScheme);
  const setColorScheme = useOdysseyStore((s) => s.setColorScheme);
  const showVariantMarkers = useOdysseyStore((s) => s.showVariantMarkers);
  const setShowVariantMarkers = useOdysseyStore((s) => s.setShowVariantMarkers);
  const engine = useOdysseyStore((s) => s.engine);

  const activeMission = ODYSSEY_MISSIONS.find((m) => m.id === activeMissionId) ?? null;
  const hasGeminiKey = Boolean(getStoredGeminiApiKey());

  const resolvedVariants = useMemo(
    () =>
      resolveClinicalVariantsOnModel({
        model: activeModel,
        mission: activeMission,
        uniprotProfile,
      }),
    [activeModel, activeMission, uniprotProfile],
  );

  useEffect(() => {
    if (rightTab === 'copilot') {
      chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [copilotMessages, rightTab]);

  if (collapsed) {
    return (
      <div className="absolute right-3 top-[74px] z-20">
        <button
          type="button"
          onClick={() => setCollapsed(false)}
          className="glass-panel rounded-xl p-2.5 text-slate-300 hover:text-cyan-300 transition flex items-center gap-1.5 text-xs cursor-pointer"
          title="Expand Scientific & Gemini Intelligence Deck"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
          <Bot className="w-4 h-4 text-cyan-400" />
        </button>
      </div>
    );
  }

  const selectedDrug =
    chemblProfile?.drugsAndMechanisms.find((d) => d.moleculeChemblId === chemblProfile.selectedCompoundId) ??
    chemblProfile?.drugsAndMechanisms[0] ??
    null;

  const interactionBadgeClass = (type: string) => {
    switch (type) {
      case 'hydrogen_bond':
        return 'bg-sky-500/20 text-sky-300 border-sky-400/35';
      case 'salt_bridge':
        return 'bg-rose-500/20 text-rose-300 border-rose-400/35';
      case 'pi_stacking':
        return 'bg-purple-500/20 text-purple-300 border-purple-400/35';
      case 'metal_coordination':
        return 'bg-teal-500/20 text-teal-300 border-teal-400/35';
      default:
        return 'bg-amber-500/20 text-amber-300 border-amber-400/35';
    }
  };

  return (
    <aside className="absolute right-3 top-[74px] bottom-[76px] z-20 w-[392px] max-w-[92vw] glass-panel rounded-2xl flex flex-col overflow-hidden">
      {/* Segmented Intelligence Tab Bar */}
      <div className="p-2.5 border-b border-slate-800/90 flex items-center justify-between gap-1.5 shrink-0">
        <div className="grid grid-cols-3 gap-1 flex-1 bg-slate-950/65 p-1 rounded-xl border border-slate-800/80">
          <button
            type="button"
            onClick={() => setRightTab('structure')}
            className={`py-1.5 px-2 rounded-lg text-[11px] font-medium flex items-center justify-center gap-1 transition cursor-pointer ${
              rightTab === 'structure'
                ? 'bg-cyan-500/25 text-cyan-200 border border-cyan-400/40'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Fold & PAE</span>
          </button>

          <button
            type="button"
            onClick={() => setRightTab('chembl')}
            className={`py-1.5 px-2 rounded-lg text-[11px] font-medium flex items-center justify-center gap-1 transition cursor-pointer ${
              rightTab === 'chembl'
                ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/40'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <FlaskConical className="w-3.5 h-3.5" />
            <span>ChEMBL SAR</span>
          </button>

          <button
            type="button"
            onClick={() => setRightTab('copilot')}
            className={`py-1.5 px-2 rounded-lg text-[11px] font-medium flex items-center justify-center gap-1 transition cursor-pointer ${
              rightTab === 'copilot'
                ? 'bg-indigo-500/30 text-indigo-100 border border-indigo-400/45'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Gemini AI</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => setCollapsed(true)}
          className="text-slate-400 hover:text-white p-1.5 rounded-lg hover:bg-slate-800/70 cursor-pointer"
          title="Collapse intelligence deck"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      {/* TAB 1: STRUCTURE, pLDDT, PAE & BINDING POCKET */}
      {rightTab === 'structure' && (
        <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
          {activeModel ? (
            <>
              {/* Kabsch 3D Conformational Shift (ΔCα) Sparkline Card when Superposed */}
              {isSuperposed && superpositionResult && superpositionResult.perResidueDeviations.length > 0 && (
                <div className="rounded-xl bg-violet-950/40 border border-violet-400/35 p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-display font-bold text-violet-100 flex items-center gap-1.5">
                      <GitCompare className="w-3.5 h-3.5 text-cyan-300" />
                      Conformational Shift (ΔCα)
                    </span>
                    <span className="font-mono-code text-xs font-semibold text-cyan-300">
                      RMSD {superpositionResult.rmsd} Å
                    </span>
                  </div>

                  {/* Interactive SVG Per-Residue ΔCα Bar Profile */}
                  <div className="h-14 w-full rounded-lg bg-slate-950/80 border border-slate-800/80 px-1.5 pt-2 pb-1 flex items-end gap-[1px] overflow-hidden">
                    {(() => {
                      const devs = superpositionResult.perResidueDeviations;
                      const step = Math.max(1, Math.ceil(devs.length / 72));
                      const sampled = devs.filter((_, idx) => idx % step === 0);
                      return sampled.map((d) => {
                        const clamped = Math.min(8, d.distance);
                        const hPct = Math.max(8, (clamped / 8) * 100);
                        const barColor =
                          d.distance >= 3.0 ? '#f43f5e' : d.distance >= 1.6 ? '#f59e0b' : '#38bdf8';
                        return (
                          <button
                            key={d.targetResSeq}
                            type="button"
                            onClick={() => engine?.flyToResidue(d.targetResSeq)}
                            title={`Res ${d.singleLetter}${d.targetResSeq}: ΔCα = ${d.distance} Å (click to inspect)`}
                            style={{ height: `${hPct}%`, backgroundColor: barColor }}
                            className="flex-1 min-w-[2px] rounded-t-xs opacity-85 hover:opacity-100 cursor-pointer"
                          />
                        );
                      });
                    })()}
                  </div>

                  {/* Top Induced-Fit Loop Shift Hotspots + 1-Click 3D ΔCα Ribbon Color Button */}
                  <div className="flex items-center justify-between gap-2 pt-0.5 flex-wrap">
                    <div className="flex flex-wrap gap-1">
                      {[...superpositionResult.perResidueDeviations]
                        .sort((a, b) => b.distance - a.distance)
                        .slice(0, 3)
                        .map((peak) => (
                          <button
                            key={peak.targetResSeq}
                            type="button"
                            onClick={() => engine?.flyToResidue(peak.targetResSeq)}
                            className="px-2 py-0.5 rounded text-[10px] font-mono-code bg-slate-900/90 hover:bg-violet-500/25 border border-violet-400/35 text-violet-200 cursor-pointer"
                          >
                            {peak.singleLetter}
                            {peak.targetResSeq}: Δ{peak.distance} Å
                          </button>
                        ))}
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        setColorScheme(
                          colorScheme === 'rmsd_deviation' ? 'secondary_structure' : 'rmsd_deviation',
                        )
                      }
                      className={`px-2 py-0.5 rounded text-[10px] font-mono-code border flex items-center gap-1 transition cursor-pointer ${
                        colorScheme === 'rmsd_deviation'
                          ? 'bg-rose-500/25 border-rose-400 text-rose-200'
                          : 'bg-cyan-500/15 border-cyan-400/40 text-cyan-200 hover:bg-cyan-500/25'
                      }`}
                    >
                      <Palette className="w-3 h-3" />
                      {colorScheme === 'rmsd_deviation' ? '3D ΔCα Active' : 'Color 3D by ΔCα'}
                    </button>
                  </div>
                </div>
              )}

              {/* Confidence / B-Factor Distribution Card */}
              <div className="rounded-xl bg-slate-900/70 border border-slate-800/90 p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-display font-bold text-slate-100">
                    {activeModel.source === 'alphafold'
                      ? 'AlphaFold pLDDT Confidence'
                      : 'Crystallographic Order & Fold'}
                  </span>
                  <span className="font-mono-code text-xs font-semibold text-cyan-300">
                    {activeModel.source === 'alphafold'
                      ? `Mean pLDDT ${activeModel.plddtSummary.meanPlddt}`
                      : `Mean B ${activeModel.plddtSummary.meanPlddt} Å²`}
                  </span>
                </div>

                {activeModel.source === 'alphafold' && (
                  <>
                    <div className="h-2.5 w-full rounded-full overflow-hidden flex bg-slate-950">
                      <div
                        style={{ width: `${activeModel.plddtSummary.veryHighFraction * 100}%` }}
                        className="bg-[#1d63ed]"
                        title={`Very High (>90): ${(activeModel.plddtSummary.veryHighFraction * 100).toFixed(1)}%`}
                      />
                      <div
                        style={{ width: `${activeModel.plddtSummary.confidentFraction * 100}%` }}
                        className="bg-[#65cbf3]"
                        title={`Confident (70-90): ${(activeModel.plddtSummary.confidentFraction * 100).toFixed(1)}%`}
                      />
                      <div
                        style={{ width: `${activeModel.plddtSummary.lowFraction * 100}%` }}
                        className="bg-[#ffdb13]"
                        title={`Low (50-70): ${(activeModel.plddtSummary.lowFraction * 100).toFixed(1)}%`}
                      />
                      <div
                        style={{ width: `${activeModel.plddtSummary.veryLowFraction * 100}%` }}
                        className="bg-[#ff7d45]"
                        title={`Disordered (<50): ${(activeModel.plddtSummary.veryLowFraction * 100).toFixed(1)}%`}
                      />
                    </div>
                    <div className="flex justify-between text-[10px] font-mono-code text-slate-400">
                      <span>&gt;90: {(activeModel.plddtSummary.veryHighFraction * 100).toFixed(0)}%</span>
                      <span>70–90: {(activeModel.plddtSummary.confidentFraction * 100).toFixed(0)}%</span>
                      <span>50–70: {(activeModel.plddtSummary.lowFraction * 100).toFixed(0)}%</span>
                      <span>&lt;50: {(activeModel.plddtSummary.veryLowFraction * 100).toFixed(0)}%</span>
                    </div>
                  </>
                )}

                <p className="text-[11px] text-slate-300 leading-relaxed">
                  {activeModel.plddtSummary.conclusion}
                </p>

                {activeModel.plddtSummary.isDisorderedWarning && (
                  <div className="rounded-lg bg-amber-950/60 border border-amber-500/40 p-2 flex items-start gap-2 text-[11px] text-amber-200">
                    <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                    <span>
                      <strong>Intrinsic Disorder Alert:</strong> Restrict pocket docking or structural alignment to the ordered PAE domain boundaries below.
                    </span>
                  </div>
                )}
              </div>

              {/* Interactive 2D PAE Matrix */}
              {paeData && (
                <div className="rounded-xl bg-slate-900/70 border border-slate-800/90 p-3">
                  {isLoadingPae && (
                    <div className="flex items-center gap-1.5 text-[10px] text-cyan-300 font-mono-code mb-1.5">
                      <Loader2 className="w-3 h-3 animate-spin" />
                      Streaming full EBI PAE JSON matrix...
                    </div>
                  )}
                  <PaeHeatmapCanvas
                    paeData={paeData}
                    highlightedRange={highlightedRange}
                    onSelectRange={(range) => highlightDomainRange(range, true)}
                  />
                </div>
              )}

              {/* Key Functional & Catalytic Residues */}
              {activeMission && activeMission.keyResidues.length > 0 && (
                <div className="rounded-xl bg-slate-900/70 border border-slate-800/90 p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-display font-bold text-slate-100 flex items-center gap-1.5">
                      <Target className="w-3.5 h-3.5 text-cyan-400" />
                      Key Functional Hotspots
                    </span>
                    <span className="text-[10px] text-slate-400">Click → 3D Fly-To</span>
                  </div>
                  <div className="space-y-1.5">
                    {activeMission.keyResidues.map((kr) => (
                      <button
                        key={kr.resSeq}
                        type="button"
                        onClick={() => engine?.flyToResidue(kr.resSeq)}
                        className="w-full text-left rounded-lg bg-slate-950/75 hover:bg-cyan-500/15 border border-slate-800 hover:border-cyan-400/40 p-2 transition cursor-pointer"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-mono-code text-xs font-semibold text-cyan-300">
                            {kr.label}
                          </span>
                          <span className="text-[10px] font-mono-code text-slate-500">
                            Res #{kr.resSeq}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-300 mt-0.5 leading-snug">{kr.role}</div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Clinical Oncology & Drug-Resistance Variants 3D Overlay Card */}
              {resolvedVariants.length > 0 && (
                <div className="rounded-xl bg-slate-900/70 border border-slate-800/90 p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-display font-bold text-slate-100 flex items-center gap-1.5">
                      <ShieldAlert className="w-3.5 h-3.5 text-rose-400" />
                      Disease & Resistance Variants ({resolvedVariants.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowVariantMarkers(!showVariantMarkers)}
                      className={`px-2 py-0.5 rounded-full text-[10px] font-mono-code border transition cursor-pointer ${
                        showVariantMarkers
                          ? 'bg-rose-500/25 border-rose-400 text-rose-200'
                          : 'bg-slate-950 border-slate-700 text-slate-400 hover:text-rose-200'
                      }`}
                    >
                      {showVariantMarkers ? '3D Pins On' : 'Show in 3D'}
                    </button>
                  </div>

                  <div className="space-y-1.5 max-h-[195px] overflow-y-auto pr-0.5">
                    {resolvedVariants.map((rv) => (
                      <button
                        key={`${rv.site.mutation}-${rv.matchedResSeq}`}
                        type="button"
                        onClick={() => {
                          if (!showVariantMarkers) setShowVariantMarkers(true);
                          engine?.flyToResidue(rv.matchedResSeq, rv.chainId);
                        }}
                        className="w-full text-left rounded-lg bg-slate-950/75 hover:bg-rose-500/15 border border-slate-800 hover:border-rose-400/40 p-2 transition cursor-pointer"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono-code text-xs font-semibold text-rose-300">
                            {rv.site.mutation}
                          </span>
                          <span
                            className={`px-1.5 py-0.5 rounded text-[9px] font-mono-code border ${
                              rv.site.clinicalSignificance === 'Drug Resistance'
                                ? 'bg-amber-500/20 text-amber-300 border-amber-400/35'
                                : 'bg-rose-500/20 text-rose-300 border-rose-400/35'
                            }`}
                          >
                            {rv.site.clinicalSignificance}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-300 mt-0.5 leading-snug">
                          {rv.site.phenotype}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Non-Covalent Protein–Ligand Interactions */}
              {activeModel.interactions.length > 0 && (
                <div className="rounded-xl bg-slate-900/70 border border-slate-800/90 p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-display font-bold text-slate-100">
                      Pocket Contacts ({activeModel.interactions.length})
                    </span>
                    <span className="text-[10px] font-mono-code text-emerald-400">
                      {activeModel.pocketResidueIndices.length} pocket aa
                    </span>
                  </div>

                  <div className="space-y-1 max-h-[210px] overflow-y-auto pr-1">
                    {activeModel.interactions.map((ix) => {
                      const res = activeModel.residues[ix.residueIndex];
                      return (
                        <button
                          key={ix.id}
                          type="button"
                          onClick={() => res && engine?.flyToResidue(res.resSeq, res.chainId)}
                          className="w-full text-left rounded-lg bg-slate-950/65 hover:bg-slate-800/80 px-2.5 py-1.5 flex items-center justify-between gap-2 text-[11px] transition cursor-pointer"
                        >
                          <div className="min-w-0">
                            <div className="font-mono-code text-slate-200 truncate">
                              {ix.residueLabel} <span className="text-slate-500">({ix.proteinAtomName})</span>
                            </div>
                            <div className="text-[10px] text-slate-400 font-mono-code">
                              ↔ {ix.ligandCompId}:{ix.ligandAtomName}
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span
                              className={`px-1.5 py-0.5 rounded text-[9px] font-mono-code border capitalize ${interactionBadgeClass(
                                ix.type,
                              )}`}
                            >
                              {ix.type.replace('_', ' ')}
                            </span>
                            <span className="font-mono-code text-xs text-slate-200 w-11 text-right">
                              {ix.distance} Å
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* UniProt Functional Summary */}
              {uniprotProfile && uniprotProfile.functionSummary && (
                <div className="rounded-xl bg-slate-900/70 border border-slate-800/90 p-3 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-display font-bold text-slate-100">
                      UniProtKB Function ({uniprotProfile.accession})
                    </span>
                    <a
                      href={`https://www.uniprot.org/uniprotkb/${uniprotProfile.accession}`}
                      target="_blank"
                      rel="noreferrer"
                      className="text-[10px] text-cyan-400 hover:underline flex items-center gap-0.5"
                    >
                      UniProt <ExternalLink className="w-2.5 h-2.5" />
                    </a>
                  </div>
                  <p className="text-[11px] text-slate-300 leading-relaxed line-clamp-5">
                    {uniprotProfile.functionSummary}
                  </p>
                </div>
              )}
            </>
          ) : (
            <div className="text-xs text-slate-400 text-center py-12">Loading structural telemetry...</div>
          )}
        </div>
      )}

      {/* TAB 2: CHEMBL DRUGS, LIPINSKI RADAR & BIOACTIVITY SAR */}
      {rightTab === 'chembl' && (
        <div className="flex-1 overflow-y-auto p-3.5 space-y-3.5">
          {isLoadingChembl && (
            <div className="flex items-center gap-2 text-xs text-emerald-300 font-mono-code">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              Syncing live EMBL-EBI ChEMBL bioactivities...
            </div>
          )}

          {chemblProfile ? (
            <>
              {/* Target Banner */}
              <div className="rounded-xl bg-slate-900/75 border border-slate-800/90 p-3 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-display font-bold text-white truncate">
                    {chemblProfile.prefName}
                  </div>
                  <div className="text-[11px] font-mono-code text-emerald-400">
                    {chemblProfile.targetChemblId} · {chemblProfile.organism}
                  </div>
                </div>
                <a
                  href={`https://www.ebi.ac.uk/chembl/target_report_card/${chemblProfile.targetChemblId}/`}
                  target="_blank"
                  rel="noreferrer"
                  className="px-2.5 py-1 rounded-lg text-[11px] bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center gap-1 shrink-0"
                >
                  ChEMBL <ExternalLink className="w-3 h-3" />
                </a>
              </div>

              {/* Clinical Modulators Selector */}
              {chemblProfile.drugsAndMechanisms.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-mono-code uppercase text-slate-400">
                    Approved & Clinical Modulators
                  </div>
                  <div className="space-y-1.5">
                    {chemblProfile.drugsAndMechanisms.slice(0, 6).map((drug) => {
                      const isSel = selectedDrug?.moleculeChemblId === drug.moleculeChemblId;
                      return (
                        <button
                          key={drug.moleculeChemblId}
                          type="button"
                          onClick={() => setSelectedChemblCompound(drug.moleculeChemblId)}
                          className={`w-full text-left rounded-xl p-2.5 border transition cursor-pointer ${
                            isSel
                              ? 'bg-emerald-500/15 border-emerald-400/50'
                              : 'bg-slate-900/65 border-slate-800/90 hover:border-slate-700'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-display text-xs font-bold text-white">
                              {drug.moleculeName}
                            </span>
                            <div className="flex items-center gap-1">
                              {drug.pdbLigandCode && (
                                <span className="px-1.5 py-0.5 rounded text-[10px] font-mono-code bg-amber-500/20 text-amber-300 border border-amber-400/30">
                                  PDB:{drug.pdbLigandCode}
                                </span>
                              )}
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-mono-code bg-emerald-500/20 text-emerald-300">
                                {drug.maxPhase >= 4 ? `Approved${drug.firstApproval ? ` '${String(drug.firstApproval).slice(-2)}` : ''}` : `Phase ${drug.maxPhase}`}
                              </span>
                            </div>
                          </div>
                          <div className="text-[11px] text-slate-300 mt-0.5">{drug.mechanismOfAction}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* 6-Axis Lipinski Radar + 2D Structure */}
              {selectedDrug && (
                <LipinskiRadarChart
                  moleculeName={selectedDrug.moleculeName}
                  moleculeChemblId={selectedDrug.moleculeChemblId}
                  imageUrl={selectedDrug.imageUrl}
                  properties={selectedDrug.properties}
                />
              )}

              {/* Nanomolar Potency & pChEMBL Landscape */}
              {chemblProfile.topBioactivities.length > 0 && (
                <div className="rounded-xl bg-slate-900/75 border border-slate-800/90 p-3 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-display font-bold text-slate-100">
                      Potency Benchmarks (IC₅₀ / Kᵢ / Kᵈ)
                    </span>
                    <span className="text-[10px] font-mono-code text-slate-400">pChEMBL = −log₁₀(M)</span>
                  </div>

                  <div className="space-y-2">
                    {chemblProfile.topBioactivities.slice(0, 6).map((act) => {
                      const pct = Math.max(12, Math.min(100, ((act.pchemblValue - 5) / 5) * 100));
                      return (
                        <div key={act.activityId} className="space-y-1">
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="font-medium text-slate-200 truncate max-w-[185px]">
                              {act.moleculeName}
                            </span>
                            <span className="font-mono-code text-emerald-300">
                              {act.standardType} {act.valueNm} nM · <strong>p{act.pchemblValue}</strong>
                            </span>
                          </div>
                          <div className="h-1.5 w-full rounded-full bg-slate-950 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-cyan-500 to-emerald-400"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="text-xs text-slate-400 text-center py-10">
              No ChEMBL target cross-reference found for the active structure. Search a human drug target or select an Odyssey Mission.
            </div>
          )}
        </div>
      )}

      {/* TAB 3: GEMINI AI STRUCTURAL COPILOT */}
      {rightTab === 'copilot' && (
        <div className="flex-1 flex flex-col min-h-0">
          {/* Copilot Mode Status Strip */}
          <div className="px-3.5 py-2 bg-slate-950/60 border-b border-slate-800/80 flex items-center justify-between text-[11px]">
            <span className="flex items-center gap-1.5 text-slate-300">
              <span
                className={`w-2 h-2 rounded-full ${
                  hasGeminiKey ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]' : 'bg-cyan-400'
                }`}
              />
              {hasGeminiKey ? 'Gemini Live Streaming Active' : 'Local Structural Intelligence Ready'}
            </span>
            <button
              type="button"
              onClick={() => setApiKeyModalOpen(true)}
              className="text-cyan-400 hover:text-cyan-300 flex items-center gap-1 cursor-pointer"
            >
              <KeyRound className="w-3 h-3" />
              <span>{hasGeminiKey ? 'Model / Key' : 'Add Gemini Key'}</span>
            </button>
          </div>

          {/* Messages Feed */}
          <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
            {copilotMessages.map((msg) => (
              <div
                key={msg.id}
                className={`rounded-2xl p-3 ${
                  msg.role === 'user'
                    ? 'bg-cyan-500/20 border border-cyan-400/35 ml-6 text-xs text-cyan-50'
                    : 'bg-slate-900/85 border border-slate-800 mr-2 space-y-2.5'
                }`}
              >
                {msg.role === 'assistant' && (
                  <div className="flex items-center justify-between text-[10px] font-mono-code text-slate-400">
                    <span className="flex items-center gap-1 text-indigo-300">
                      <Bot className="w-3.5 h-3.5" />
                      {msg.source === 'gemini' ? 'Gemini AI Copilot' : 'Odyssey Structural Engine'}
                    </span>
                    {msg.isStreaming && <Loader2 className="w-3 h-3 animate-spin text-cyan-400" />}
                  </div>
                )}

                {msg.role === 'user' ? (
                  <div className="space-y-1">
                    {msg.attachedVisionSnapshot && (
                      <div className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-cyan-950/80 border border-cyan-400/40 text-[9px] font-mono-code text-cyan-300">
                        <Camera className="w-2.5 h-2.5" />
                        Live 3D WebGL Frame Attached
                      </div>
                    )}
                    <div>{msg.content}</div>
                  </div>
                ) : (
                  <FormattedCopilotText text={msg.content} />
                )}

                {/* Executable 3D Scene Pilot Chips */}
                {msg.actions && msg.actions.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {msg.actions.map((act, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => executeSceneCommand(act.command)}
                        className="px-2.5 py-1 rounded-lg text-[11px] font-medium bg-indigo-500/20 hover:bg-indigo-500/35 text-indigo-200 border border-indigo-400/40 transition flex items-center gap-1 cursor-pointer"
                      >
                        <Sparkles className="w-3 h-3 text-cyan-300" />
                        {act.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}
            <div ref={chatBottomRef} />
          </div>

          {/* Quick Prompts + Chat Input */}
          <div className="p-3 border-t border-slate-800/90 bg-slate-950/70 space-y-2 shrink-0">
            <div className="flex gap-1.5 overflow-x-auto pb-0.5">
              {QUICK_PROMPTS.map((qp) => (
                <button
                  key={qp}
                  type="button"
                  disabled={isCopilotStreaming}
                  onClick={() => sendCopilotPrompt(qp)}
                  className="px-2.5 py-1 rounded-full text-[10px] bg-slate-900 hover:bg-slate-800 border border-slate-700/80 text-slate-300 whitespace-nowrap transition cursor-pointer"
                >
                  {qp}
                </button>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!inputPrompt.trim()) return;
                sendCopilotPrompt(inputPrompt);
                setInputPrompt('');
              }}
              className="flex items-center gap-1.5"
            >
              <button
                type="button"
                onClick={() => setAttachVisionSnapshot(!attachVisionSnapshot)}
                className={`p-2 rounded-xl border transition cursor-pointer shrink-0 ${
                  attachVisionSnapshot
                    ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                    : 'bg-slate-900/90 border-slate-700/80 text-slate-400 hover:text-cyan-300'
                }`}
                title="Attach live 3D WebGL viewport snapshot for Multimodal Gemini Vision analysis"
              >
                <Camera className="w-4 h-4" />
              </button>
              <input
                type="text"
                value={inputPrompt}
                onChange={(e) => setInputPrompt(e.target.value)}
                placeholder={
                  attachVisionSnapshot
                    ? 'Ask Gemini Vision about this 3D camera view...'
                    : 'Ask about pocket contacts, pLDDT, RMSD, or SAR...'
                }
                className="flex-1 bg-slate-900/90 border border-slate-700/80 focus:border-cyan-400/60 rounded-xl px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none"
              />
              <button
                type="submit"
                disabled={isCopilotStreaming || !inputPrompt.trim()}
                className="p-2 rounded-xl bg-cyan-500/25 hover:bg-cyan-500/40 disabled:opacity-40 border border-cyan-400/45 text-cyan-200 transition cursor-pointer"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        </div>
      )}
    </aside>
  );
};
