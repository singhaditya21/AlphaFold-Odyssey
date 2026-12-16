import { Compass, Dna, FlaskConical, Globe2, Loader2, Play, Search, Sparkles, X } from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { MISSION_CATEGORIES, ODYSSEY_MISSIONS } from '../data/missions';
import { searchRcsbPdbEntries, type PdbSearchHit } from '../services/pdbClient';
import { searchUniprotProteins, type UniprotSearchCandidate } from '../services/uniprotClient';
import { useOdysseyStore } from '../store/useOdysseyStore';
import type { MissionCategory } from '../types/odyssey';

export const MolecularAtlasModal: React.FC = () => {
  const isOpen = useOdysseyStore((s) => s.isAtlasOpen);
  const setAtlasOpen = useOdysseyStore((s) => s.setAtlasOpen);
  const activeMissionId = useOdysseyStore((s) => s.activeMissionId);
  const loadMission = useOdysseyStore((s) => s.loadMission);
  const startOdysseyTour = useOdysseyStore((s) => s.startOdysseyTour);
  const loadCustomAccession = useOdysseyStore((s) => s.loadCustomAccession);

  const [selectedCategory, setSelectedCategory] = useState<'ALL' | MissionCategory>('ALL');
  const [filterText, setFilterText] = useState('');
  const [isSearchingLive, setIsSearchingLive] = useState(false);
  const [liveUniprotHits, setLiveUniprotHits] = useState<UniprotSearchCandidate[]>([]);
  const [livePdbHits, setLivePdbHits] = useState<PdbSearchHit[]>([]);

  useEffect(() => {
    if (!isOpen) return;
    const q = filterText.trim();
    if (q.length < 2) {
      setLiveUniprotHits([]);
      setLivePdbHits([]);
      return;
    }

    const timer = setTimeout(async () => {
      setIsSearchingLive(true);
      const [uHits, pHits] = await Promise.all([
        searchUniprotProteins(q, 5),
        searchRcsbPdbEntries(q, 5),
      ]);
      setLiveUniprotHits(uHits);
      setLivePdbHits(pHits);
      setIsSearchingLive(false);
    }, 320);

    return () => clearTimeout(timer);
  }, [filterText, isOpen]);

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { ALL: ODYSSEY_MISSIONS.length };
    for (const m of ODYSSEY_MISSIONS) {
      counts[m.category] = (counts[m.category] ?? 0) + 1;
    }
    return counts;
  }, []);

  const filteredMissions = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    return ODYSSEY_MISSIONS.filter((m) => {
      if (selectedCategory !== 'ALL' && m.category !== selectedCategory) return false;
      if (!q) return true;
      const hay =
        `${m.title} ${m.subtitle} ${m.tagline} ${m.geneSymbol} ${m.proteinName} ${m.pdbId} ${m.uniprotId} ${m.ligandName} ${m.ligandCode} ${m.category}`.toLowerCase();
      return hay.includes(q);
    });
  }, [selectedCategory, filterText]);

  if (!isOpen) return null;

  const handleLaunchMission = async (missionId: string, withTour: boolean) => {
    setAtlasOpen(false);
    await loadMission(missionId);
    if (withTour) {
      await startOdysseyTour();
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-md flex items-center justify-center p-3 sm:p-5">
      <div className="glass-panel rounded-2xl w-full max-w-5xl max-h-[88vh] flex flex-col overflow-hidden border-cyan-400/35 shadow-2xl">
        {/* Modal Header */}
        <div className="px-5 py-4 border-b border-slate-800/90 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-cyan-400 via-indigo-500 to-emerald-400 p-[1px]">
              <div className="w-full h-full rounded-[11px] bg-slate-950 flex items-center justify-center">
                <Globe2 className="w-5 h-5 text-cyan-300" />
              </div>
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-display text-base sm:text-lg font-bold text-white">
                  Molecular Universe Atlas
                </h2>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-mono-code bg-cyan-500/20 text-cyan-300 border border-cyan-400/35">
                  {ODYSSEY_MISSIONS.length} Curated + 200M+ Live DB
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Browse 7 biological & therapeutic categories or query any UniProt / AlphaFold / RCSB PDB accession live.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setAtlasOpen(false)}
            className="text-slate-400 hover:text-white p-1.5 rounded-xl hover:bg-slate-800/80 transition cursor-pointer"
            title="Close Atlas (Esc)"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Search + Category Filter Bar */}
        <div className="px-5 py-3 bg-slate-950/55 border-b border-slate-800/80 space-y-2.5 shrink-0">
          <div className="relative flex items-center">
            {isSearchingLive ? (
              <Loader2 className="w-4 h-4 text-cyan-400 animate-spin absolute left-3.5" />
            ) : (
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5" />
            )}
            <input
              type="text"
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              placeholder={`Filter ${ODYSSEY_MISSIONS.length} curated complexes (e.g. GLP-1, Ozempic, Alzheimer, HIV, GFP, Statin) or search any UniProt / PDB...`}
              className="w-full bg-slate-900/90 border border-slate-700/80 focus:border-cyan-400/70 rounded-xl pl-10 pr-9 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none"
            />
            {filterText && (
              <button
                type="button"
                onClick={() => setFilterText('')}
                className="absolute right-3 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* 7 Scientific Category Filter Pills */}
          <div className="flex flex-wrap items-center gap-1.5">
            {MISSION_CATEGORIES.map((cat) => {
              const active = selectedCategory === cat.id;
              const count = categoryCounts[cat.id] ?? 0;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategory(cat.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-medium whitespace-nowrap flex items-center gap-1.5 transition border cursor-pointer ${
                    active
                      ? 'bg-cyan-500/20 border-cyan-400/60 text-cyan-100 shadow-sm'
                      : 'bg-slate-900/70 border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700'
                  }`}
                >
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: cat.accent }}
                  />
                  <span>{cat.label}</span>
                  <span className="text-[10px] font-mono-code opacity-75">({count})</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Scrollable Curated Cards + Live Database Hits */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {filteredMissions.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {filteredMissions.map((m) => {
                const isCurrent = m.id === activeMissionId;
                return (
                  <div
                    key={m.id}
                    className={`rounded-2xl p-3.5 border transition flex flex-col justify-between gap-3 ${
                      isCurrent
                        ? 'bg-cyan-500/12 border-cyan-400/55 shadow-[0_0_24px_-8px_rgba(56,189,248,0.45)]'
                        : 'bg-slate-900/70 border-slate-800/90 hover:border-slate-700 hover:bg-slate-900/95'
                    }`}
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-[10px] font-mono-code text-slate-300">
                          <span
                            className="w-2 h-2 rounded-full"
                            style={{ backgroundColor: m.accentColor }}
                          />
                          {m.category}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-slate-950 border border-slate-800 font-mono-code text-[10px] font-semibold text-cyan-300">
                          {m.geneSymbol}
                        </span>
                      </div>

                      <h3 className="font-display text-sm font-bold text-white leading-snug">
                        {m.title}
                      </h3>
                      <div className="text-[11px] font-medium text-cyan-200/90 truncate">
                        {m.subtitle}
                      </div>
                      <p className="text-[11px] text-slate-400 leading-relaxed line-clamp-2">
                        {m.tagline}
                      </p>
                    </div>

                    <div className="space-y-2.5 pt-1 border-t border-slate-800/80">
                      <div className="flex flex-wrap items-center gap-1 text-[10px] font-mono-code">
                        <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-400/25">
                          PDB {m.pdbId}
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-blue-500/15 text-blue-300 border border-blue-400/25">
                          AF {m.uniprotId}
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-400/25 truncate max-w-[130px]">
                          {m.ligandCode} · {m.ligandName}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleLaunchMission(m.id, false)}
                          className="px-2.5 py-1.5 rounded-xl text-xs font-medium bg-slate-800/90 hover:bg-slate-700 text-slate-100 flex items-center justify-center gap-1.5 transition cursor-pointer"
                        >
                          <Compass className="w-3.5 h-3.5 text-cyan-400" />
                          <span>Explore 3D</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleLaunchMission(m.id, true)}
                          className="px-2.5 py-1.5 rounded-xl text-xs font-medium bg-cyan-500/20 hover:bg-cyan-500/35 border border-cyan-400/40 text-cyan-100 flex items-center justify-center gap-1.5 transition cursor-pointer"
                        >
                          <Play className="w-3 h-3 fill-current" />
                          <span>4-Ch Tour</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="text-center py-6 text-xs text-slate-400">
              No curated Atlas cards match "{filterText}" in this category — check live UniProtKB & RCSB PDB hits below!
            </div>
          )}

          {/* Live 200M+ UniProt/AlphaFold & RCSB PDB Search Results */}
          {(liveUniprotHits.length > 0 || livePdbHits.length > 0) && (
            <div className="rounded-2xl bg-slate-950/70 border border-slate-800 p-4 space-y-3">
              <div className="flex items-center gap-2 text-xs font-display font-bold text-cyan-300">
                <Dna className="w-4 h-4" />
                <span>Live Proteome & Experimental PDB Search Results for "{filterText.trim()}"</span>
              </div>

              {liveUniprotHits.length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  {liveUniprotHits.map((hit) => (
                    <div
                      key={hit.accession}
                      className="rounded-xl bg-slate-900/85 border border-slate-800 p-2.5 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-white truncate">
                          {hit.geneName} · <span className="font-normal text-slate-300">{hit.proteinName}</span>
                        </div>
                        <div className="text-[10px] font-mono-code text-slate-400">
                          {hit.accession} · {hit.organism} ({hit.length} aa)
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setAtlasOpen(false);
                            loadCustomAccession({
                              uniprotId: hit.accession,
                              pdbId: hit.topPdbId ?? undefined,
                              geneSymbol: hit.geneName,
                              chemblTargetId: hit.chemblTargetId,
                              preferSource: 'alphafold',
                            });
                          }}
                          className="px-2 py-1 rounded-lg text-[10px] font-mono-code bg-blue-500/20 hover:bg-blue-500/35 text-blue-200 border border-blue-400/35 flex items-center gap-1 cursor-pointer"
                        >
                          <Sparkles className="w-2.5 h-2.5" />
                          AlphaFold
                        </button>
                        {hit.topPdbId && (
                          <button
                            type="button"
                            onClick={() => {
                              setAtlasOpen(false);
                              loadCustomAccession({
                                uniprotId: hit.accession,
                                pdbId: hit.topPdbId ?? undefined,
                                geneSymbol: hit.geneName,
                                chemblTargetId: hit.chemblTargetId,
                                preferSource: 'pdb',
                              });
                            }}
                            className="px-2 py-1 rounded-lg text-[10px] font-mono-code bg-emerald-500/20 hover:bg-emerald-500/35 text-emerald-200 border border-emerald-400/35 flex items-center gap-1 cursor-pointer"
                          >
                            <FlaskConical className="w-2.5 h-2.5" />
                            {hit.topPdbId}
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {livePdbHits.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <span className="text-[10px] font-mono-code text-slate-400 mr-1">Direct RCSB PDBs:</span>
                  {livePdbHits.map((p) => (
                    <button
                      key={p.pdbId}
                      type="button"
                      onClick={() => {
                        setAtlasOpen(false);
                        loadCustomAccession({ pdbId: p.pdbId, preferSource: 'pdb' });
                      }}
                      className="px-2.5 py-1 rounded-lg text-xs font-mono-code bg-slate-900 hover:bg-emerald-500/20 border border-slate-700 hover:border-emerald-400/50 text-emerald-300 cursor-pointer"
                    >
                      PDB {p.pdbId}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
