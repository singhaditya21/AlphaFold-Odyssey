import {
  Camera,
  Check,
  ChevronDown,
  Compass,
  Dna,
  Download,
  FileCode2,
  FileText,
  FlaskConical,
  GitCompare,
  HelpCircle,
  KeyRound,
  Link2,
  Loader2,
  Play,
  Search,
  Sparkles,
  Upload,
} from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { ODYSSEY_MISSIONS } from '../data/missions';
import { getStoredGeminiApiKey } from '../services/geminiCopilot';
import { searchRcsbPdbEntries, type PdbSearchHit } from '../services/pdbClient';
import { buildScientificMarkdownReport, serializeStructureToPdb } from '../services/structureExporter';
import { searchUniprotProteins, type UniprotSearchCandidate } from '../services/uniprotClient';
import { useOdysseyStore } from '../store/useOdysseyStore';

export const TopCommandBar: React.FC = () => {
  const [missionMenuOpen, setMissionMenuOpen] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [query, setQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const [uniprotHits, setUniprotHits] = useState<UniprotSearchCandidate[]>([]);
  const [pdbHits, setPdbHits] = useState<PdbSearchHit[]>([]);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const missionRef = useRef<HTMLDivElement | null>(null);
  const searchRef = useRef<HTMLDivElement | null>(null);
  const exportRef = useRef<HTMLDivElement | null>(null);

  const activeMissionId = useOdysseyStore((s) => s.activeMissionId);
  const activeMode = useOdysseyStore((s) => s.activeMode);
  const activeModel = useOdysseyStore((s) => s.activeModel);
  const superposedGhostModel = useOdysseyStore((s) => s.superposedGhostModel);
  const superpositionResult = useOdysseyStore((s) => s.superpositionResult);
  const paeData = useOdysseyStore((s) => s.paeData);
  const chemblProfile = useOdysseyStore((s) => s.chemblProfile);
  const isSuperposed = useOdysseyStore((s) => s.isSuperposed);
  const isTourActive = useOdysseyStore((s) => s.isTourActive);
  const engine = useOdysseyStore((s) => s.engine);

  const loadMission = useOdysseyStore((s) => s.loadMission);
  const switchStructureSource = useOdysseyStore((s) => s.switchStructureSource);
  const toggleSuperposition = useOdysseyStore((s) => s.toggleSuperposition);
  const loadCustomAccession = useOdysseyStore((s) => s.loadCustomAccession);
  const loadUploadedFile = useOdysseyStore((s) => s.loadUploadedFile);
  const startOdysseyTour = useOdysseyStore((s) => s.startOdysseyTour);
  const stopOdysseyTour = useOdysseyStore((s) => s.stopOdysseyTour);
  const setApiKeyModalOpen = useOdysseyStore((s) => s.setApiKeyModalOpen);
  const isApiKeyModalOpen = useOdysseyStore((s) => s.isApiKeyModalOpen);
  const setShortcutsOpen = useOdysseyStore((s) => s.setShortcutsOpen);
  const getShareableSceneUrl = useOdysseyStore((s) => s.getShareableSceneUrl);

  const handleCopyShareLink = async () => {
    const shareUrl = getShareableSceneUrl();
    try {
      await navigator.clipboard.writeText(shareUrl);
    } catch {
      // Fallback if clipboard API restricted
    }
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 1800);
  };

  const activeMission = ODYSSEY_MISSIONS.find((m) => m.id === activeMissionId);
  const hasGeminiKey = Boolean(getStoredGeminiApiKey()) || isApiKeyModalOpen === false && Boolean(getStoredGeminiApiKey());

  // Close popovers on outside click
  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (missionRef.current && !missionRef.current.contains(e.target as Node)) {
        setMissionMenuOpen(false);
      }
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
      }
      if (exportRef.current && !exportRef.current.contains(e.target as Node)) {
        setExportMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  // Debounced live search across UniProtKB & RCSB PDB
  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setUniprotHits([]);
      setPdbHits([]);
      return;
    }

    const timer = setTimeout(async () => {
      setIsSearching(true);
      const [uRes, pRes] = await Promise.all([
        searchUniprotProteins(trimmed, 5),
        searchRcsbPdbEntries(trimmed, 4),
      ]);
      setUniprotHits(uRes);
      setPdbHits(pRes);
      setIsSearching(false);
    }, 320);

    return () => clearTimeout(timer);
  }, [query]);

  const handleDirectSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = query.trim();
    if (!raw) return;

    // 4-char PDB code pattern (starts with digit 1-9 + 3 alphanumeric)
    if (/^[1-9][A-Za-z0-9]{3}$/.test(raw)) {
      loadCustomAccession({ pdbId: raw.toUpperCase(), preferSource: 'pdb' });
      setSearchOpen(false);
      return;
    }

    // Standard UniProt accession pattern (6 or 10 chars, e.g. P00533, O60885, A0A024RBG1)
    if (/^[OPQ][0-9][A-Z0-9]{3}[0-9]$|^[A-NR-Z][0-9]([A-Z][A-Z0-9]{2}[0-9]){1,2}$/i.test(raw)) {
      loadCustomAccession({ uniprotId: raw.toUpperCase(), preferSource: 'alphafold' });
      setSearchOpen(false);
      return;
    }

    if (uniprotHits[0]) {
      const hit = uniprotHits[0];
      loadCustomAccession({
        uniprotId: hit.accession,
        pdbId: hit.topPdbId ?? undefined,
        geneSymbol: hit.geneName,
        chemblTargetId: hit.chemblTargetId,
        preferSource: 'alphafold',
      });
      setSearchOpen(false);
    } else if (pdbHits[0]) {
      loadCustomAccession({ pdbId: pdbHits[0].pdbId, preferSource: 'pdb' });
      setSearchOpen(false);
    }
  };

  const triggerBlobDownload = (filename: string, content: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.download = filename;
    link.href = url;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  };

  const handleExportPdb = () => {
    const target = isSuperposed && superposedGhostModel ? superposedGhostModel : activeModel;
    if (!target) return;
    const note =
      isSuperposed && superpositionResult
        ? `Kabsch SVD Aligned onto ${activeModel?.id} (RMSD ${superpositionResult.rmsd} A)`
        : undefined;
    const pdbContent = serializeStructureToPdb(target, note);
    triggerBlobDownload(
      `${target.id.toLowerCase()}${isSuperposed ? '-kabsch-aligned' : ''}.pdb`,
      pdbContent,
      'chemical/x-pdb',
    );
    setExportMenuOpen(false);
  };

  const handleExportReport = () => {
    if (!activeModel) return;
    const report = buildScientificMarkdownReport({
      model: activeModel,
      paeData,
      chemblProfile,
      superposition: superpositionResult,
    });
    triggerBlobDownload(
      `alphafold-odyssey-${activeModel.id.toLowerCase()}-brief.md`,
      report,
      'text/markdown',
    );
    setExportMenuOpen(false);
  };

  const handleSnapshot = () => {
    if (!engine) return;
    const url = engine.captureSnapshotDataUrl();
    const link = document.createElement('a');
    link.download = `alphafold-odyssey-${activeModel?.id ?? 'universe'}.png`;
    link.href = url;
    link.click();
    setExportMenuOpen(false);
  };

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        loadUploadedFile(file.name, reader.result);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <header className="absolute top-3 left-3 right-3 z-30 flex items-center justify-between gap-2.5 pointer-events-none">
      {/* Brand + Flagship Mission Picker */}
      <div className="pointer-events-auto flex items-center gap-2">
        <div className="glass-panel rounded-xl px-3 py-2 flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-cyan-400 via-indigo-500 to-emerald-400 p-[1px]">
            <div className="w-full h-full rounded-[7px] bg-slate-950 flex items-center justify-center">
              <Dna className="w-4 h-4 text-cyan-300" />
            </div>
          </div>
          <div className="hidden sm:block leading-tight">
            <div className="font-display text-sm font-bold tracking-tight text-white">
              AlphaFold <span className="text-cyan-400">Odyssey</span>
            </div>
            <div className="text-[10px] text-slate-400 font-mono-code">
              3D Molecular & Drug Universe
            </div>
          </div>
        </div>

        {/* Mission Selector Dropdown */}
        <div ref={missionRef} className="relative">
          <button
            type="button"
            onClick={() => setMissionMenuOpen((v) => !v)}
            className="glass-panel rounded-xl px-3 py-2 flex items-center gap-2 text-xs hover:border-cyan-400/50 transition cursor-pointer"
          >
            <Compass className="w-4 h-4 text-cyan-400 shrink-0" />
            <div className="text-left leading-tight max-w-[175px] truncate">
              <div className="font-semibold text-slate-100 truncate">
                {activeMission ? activeMission.title : 'Explore Flagship Missions'}
              </div>
              <div className="text-[10px] text-slate-400 font-mono-code truncate">
                {activeMission
                  ? `${activeMission.geneSymbol} · ${activeMission.pdbId} / ${activeMission.uniprotId}`
                  : '6 Curated Drug-Discovery Tours'}
              </div>
            </div>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          </button>

          {missionMenuOpen && (
            <div className="absolute left-0 mt-2 w-[360px] glass-panel rounded-2xl p-2 shadow-2xl border-slate-700/80 space-y-1 z-50">
              <div className="px-2.5 py-1 text-[10px] font-mono-code uppercase tracking-wider text-slate-400">
                Curated Structural & Drug-Discovery Missions
              </div>
              {ODYSSEY_MISSIONS.map((m) => {
                const selected = m.id === activeMissionId;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      loadMission(m.id);
                      setMissionMenuOpen(false);
                    }}
                    className={`w-full text-left rounded-xl p-2.5 transition flex items-start gap-2.5 cursor-pointer ${
                      selected
                        ? 'bg-cyan-500/15 border border-cyan-400/40'
                        : 'hover:bg-slate-800/70 border border-transparent'
                    }`}
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full mt-1.5 shrink-0"
                      style={{ backgroundColor: m.accentColor }}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-display text-xs font-bold text-white truncate">
                          {m.title}
                        </span>
                        <span className="text-[10px] font-mono-code px-1.5 py-0.5 rounded bg-slate-900 text-cyan-300 shrink-0">
                          {m.geneSymbol}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-300 truncate">{m.subtitle}</div>
                      <div className="text-[10px] text-slate-400 mt-0.5 line-clamp-2">{m.tagline}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Guided Odyssey Story Tour Button */}
        {activeMission && (
          <button
            type="button"
            onClick={() => (isTourActive ? stopOdysseyTour() : startOdysseyTour())}
            className={`glass-panel rounded-xl px-3 py-2 text-xs font-medium flex items-center gap-1.5 transition cursor-pointer ${
              isTourActive
                ? 'border-cyan-400 bg-cyan-500/25 text-cyan-100'
                : 'hover:border-cyan-400/50 text-cyan-300'
            }`}
            title="Launch 4-chapter choreographed 3D Odyssey Story Tour"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span className="hidden xl:inline">{isTourActive ? 'Tour Active' : 'Start Odyssey Tour'}</span>
          </button>
        )}
      </div>

      {/* Universal Scientific Search Omnibox */}
      <div ref={searchRef} className="pointer-events-auto relative flex-1 max-w-md hidden md:block">
        <form onSubmit={handleDirectSearchSubmit}>
          <div className="glass-panel rounded-xl px-3 py-2 flex items-center gap-2 focus-within:border-cyan-400/60 transition">
            {isSearching ? (
              <Loader2 className="w-4 h-4 text-cyan-400 animate-spin shrink-0" />
            ) : (
              <Search className="w-4 h-4 text-slate-400 shrink-0" />
            )}
            <input
              type="text"
              value={query}
              onFocus={() => setSearchOpen(true)}
              onChange={(e) => {
                setQuery(e.target.value);
                setSearchOpen(true);
              }}
              placeholder="Search gene, protein, UniProt (P00533), or PDB (6OIM)..."
              className="w-full bg-transparent text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none"
            />
          </div>
        </form>

        {searchOpen && (uniprotHits.length > 0 || pdbHits.length > 0) && (
          <div className="absolute left-0 right-0 mt-2 glass-panel rounded-2xl p-2.5 shadow-2xl space-y-2 z-50 max-h-[380px] overflow-y-auto">
            {uniprotHits.length > 0 && (
              <div className="space-y-1">
                <div className="px-2 text-[10px] font-mono-code uppercase text-slate-400">
                  UniProtKB & AlphaFold Proteome Matches
                </div>
                {uniprotHits.map((hit) => (
                  <div
                    key={hit.accession}
                    className="rounded-xl p-2 hover:bg-slate-800/75 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-white truncate">
                        {hit.geneName} · <span className="text-slate-300 font-normal">{hit.proteinName}</span>
                      </div>
                      <div className="text-[10px] font-mono-code text-slate-400">
                        {hit.accession} · {hit.organism} ({hit.length} aa)
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          loadCustomAccession({
                            uniprotId: hit.accession,
                            pdbId: hit.topPdbId ?? undefined,
                            geneSymbol: hit.geneName,
                            chemblTargetId: hit.chemblTargetId,
                            preferSource: 'alphafold',
                          });
                          setSearchOpen(false);
                        }}
                        className="px-2 py-1 rounded-lg text-[10px] font-mono-code bg-blue-500/20 hover:bg-blue-500/35 text-blue-200 border border-blue-400/35 cursor-pointer"
                      >
                        AlphaFold
                      </button>
                      {hit.topPdbId && (
                        <button
                          type="button"
                          onClick={() => {
                            loadCustomAccession({
                              uniprotId: hit.accession,
                              pdbId: hit.topPdbId ?? undefined,
                              geneSymbol: hit.geneName,
                              chemblTargetId: hit.chemblTargetId,
                              preferSource: 'pdb',
                            });
                            setSearchOpen(false);
                          }}
                          className="px-2 py-1 rounded-lg text-[10px] font-mono-code bg-emerald-500/20 hover:bg-emerald-500/35 text-emerald-200 border border-emerald-400/35 cursor-pointer"
                        >
                          PDB {hit.topPdbId}
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {pdbHits.length > 0 && (
              <div className="space-y-1 pt-1 border-t border-slate-800">
                <div className="px-2 text-[10px] font-mono-code uppercase text-slate-400">
                  RCSB PDB Experimental Entries
                </div>
                <div className="flex flex-wrap gap-1.5 px-1">
                  {pdbHits.map((p) => (
                    <button
                      key={p.pdbId}
                      type="button"
                      onClick={() => {
                        loadCustomAccession({ pdbId: p.pdbId, preferSource: 'pdb' });
                        setSearchOpen(false);
                      }}
                      className="px-2.5 py-1 rounded-lg text-xs font-mono-code bg-slate-900 hover:bg-emerald-500/20 border border-slate-700 hover:border-emerald-400/50 text-emerald-300 cursor-pointer"
                    >
                      {p.pdbId}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Right Mode Switcher & Utility Actions */}
      <div className="pointer-events-auto flex items-center gap-2">
        {/* Source Switcher: Holo PDB vs AlphaFold vs Kabsch Superpose */}
        <div className="glass-panel rounded-xl p-1 flex items-center gap-1 text-xs shrink-0">
          <button
            type="button"
            onClick={() => switchStructureSource('pdb')}
            className={`px-2.5 py-1.5 rounded-lg font-medium whitespace-nowrap flex items-center gap-1.5 transition cursor-pointer ${
              activeMode === 'pdb' && !isSuperposed
                ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/40'
                : 'text-slate-400 hover:text-slate-200'
            }`}
            title="Experimental RCSB PDB Co-Crystal Structure"
          >
            <FlaskConical className="w-3.5 h-3.5 shrink-0" />
            <span>Holo PDB</span>
          </button>

          <button
            type="button"
            onClick={() => switchStructureSource('alphafold')}
            className={`px-2.5 py-1.5 rounded-lg font-medium whitespace-nowrap flex items-center gap-1.5 transition cursor-pointer ${
              activeMode === 'alphafold' && !isSuperposed
                ? 'bg-blue-500/25 text-blue-200 border border-blue-400/40'
                : 'text-slate-400 hover:text-slate-200'
            }`}
            title="Full-Length AlphaFold Predicted Model"
          >
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
            <span>AlphaFold</span>
          </button>

          <button
            type="button"
            onClick={() => toggleSuperposition()}
            className={`px-2.5 py-1.5 rounded-lg font-medium whitespace-nowrap flex items-center gap-1.5 transition cursor-pointer ${
              isSuperposed
                ? 'bg-violet-500/30 text-violet-100 border border-violet-400/50'
                : 'text-slate-400 hover:text-slate-200'
            }`}
            title="Kabsch 3D SVD Alignment: Superpose AlphaFold onto Experimental PDB"
          >
            <GitCompare className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden lg:inline">Superpose</span>
          </button>
        </div>

        {/* Upload PDB/mmCIF */}
        <input
          ref={fileInputRef}
          type="file"
          accept=".pdb,.cif,.mmcif,.ent"
          onChange={handleFileInput}
          className="hidden"
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="glass-panel rounded-xl p-2.5 text-slate-300 hover:text-cyan-300 hover:border-cyan-400/45 transition cursor-pointer"
          title="Upload local .PDB or .mmCIF structure"
        >
          <Upload className="w-4 h-4" />
        </button>

        {/* Share Deep-Link Scene URL */}
        <button
          type="button"
          onClick={handleCopyShareLink}
          className={`glass-panel rounded-xl p-2.5 transition cursor-pointer ${
            copiedLink
              ? 'text-emerald-300 border-emerald-400/60 bg-emerald-500/20'
              : 'text-slate-300 hover:text-cyan-300 hover:border-cyan-400/45'
          }`}
          title="Copy shareable deep-link URL for current 3D scene"
        >
          {copiedLink ? <Check className="w-4 h-4" /> : <Link2 className="w-4 h-4" />}
        </button>

        {/* Export Dropdown (PNG Snapshot, Aligned .PDB, Scientific Markdown Brief) */}
        <div ref={exportRef} className="relative">
          <button
            type="button"
            onClick={() => setExportMenuOpen((v) => !v)}
            className="glass-panel rounded-xl p-2.5 text-slate-300 hover:text-cyan-300 hover:border-cyan-400/45 transition cursor-pointer"
            title="Export PNG Snapshot, Aligned .PDB Coordinates, or Scientific Brief"
          >
            <Download className="w-4 h-4" />
          </button>

          {exportMenuOpen && (
            <div className="absolute right-0 mt-2 w-56 glass-panel rounded-xl p-1.5 shadow-2xl border-slate-700/80 space-y-1 z-50 text-xs">
              <button
                type="button"
                onClick={handleSnapshot}
                className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-slate-800/80 text-slate-200 flex items-center gap-2 cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5 text-cyan-400" />
                <span>Capture 3D PNG Snapshot</span>
              </button>
              <button
                type="button"
                onClick={handleExportPdb}
                className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-slate-800/80 text-slate-200 flex items-center gap-2 cursor-pointer"
              >
                <FileCode2 className="w-3.5 h-3.5 text-emerald-400" />
                <span>{isSuperposed ? 'Export Aligned AF .PDB' : 'Export Structure .PDB'}</span>
              </button>
              <button
                type="button"
                onClick={handleExportReport}
                className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-slate-800/80 text-slate-200 flex items-center gap-2 cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5 text-indigo-400" />
                <span>Export Pocket & SAR Brief (.md)</span>
              </button>
            </div>
          )}
        </div>

        {/* Keyboard Shortcuts Guide */}
        <button
          type="button"
          onClick={() => setShortcutsOpen(true)}
          className="glass-panel rounded-xl p-2.5 text-slate-300 hover:text-cyan-300 hover:border-cyan-400/45 transition cursor-pointer hidden sm:flex"
          title="Keyboard Shortcuts (?)"
        >
          <HelpCircle className="w-4 h-4" />
        </button>

        {/* Gemini API Key & Data Attribution Modal */}
        <button
          type="button"
          onClick={() => setApiKeyModalOpen(true)}
          className="glass-panel rounded-xl px-2.5 py-2.5 text-slate-300 hover:text-cyan-300 hover:border-cyan-400/45 transition flex items-center gap-1.5 cursor-pointer relative"
          title="Configure Gemini AI Key & View Scientific Data Attributions"
        >
          <KeyRound className="w-4 h-4" />
          <span
            className={`w-2 h-2 rounded-full ${
              hasGeminiKey ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]' : 'bg-slate-500'
            }`}
          />
        </button>
      </div>
    </header>
  );
};
