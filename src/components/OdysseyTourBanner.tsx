import { ChevronLeft, ChevronRight, Compass, Sparkles, X } from 'lucide-react';
import React from 'react';
import { ODYSSEY_MISSIONS } from '../data/missions';
import { generateDynamicTourChapters } from '../services/dynamicTourGenerator';
import { useOdysseyStore } from '../store/useOdysseyStore';

export const OdysseyTourBanner: React.FC = () => {
  const isTourActive = useOdysseyStore((s) => s.isTourActive);
  const activeMissionId = useOdysseyStore((s) => s.activeMissionId);
  const activeModel = useOdysseyStore((s) => s.activeModel);
  const paeData = useOdysseyStore((s) => s.paeData);
  const uniprotProfile = useOdysseyStore((s) => s.uniprotProfile);
  const chapterIndex = useOdysseyStore((s) => s.tourChapterIndex);
  const setTourChapter = useOdysseyStore((s) => s.setTourChapter);
  const stopOdysseyTour = useOdysseyStore((s) => s.stopOdysseyTour);
  const isLeftDockCollapsed = useOdysseyStore((s) => s.isLeftDockCollapsed);
  const isRightDockCollapsed = useOdysseyStore((s) => s.isRightDockCollapsed);

  if (!isTourActive) return null;

  const mission = ODYSSEY_MISSIONS.find((m) => m.id === activeMissionId);
  const chapters = mission
    ? mission.chapters
    : activeModel
      ? generateDynamicTourChapters({ model: activeModel, paeData, uniprotProfile })
      : [];
  if (chapters.length === 0) return null;

  const chapter = chapters[chapterIndex] ?? chapters[0];
  const total = chapters.length;

  return (
    <div
      style={{
        left: isLeftDockCollapsed ? 64 : 268,
        right: isRightDockCollapsed ? 64 : 412,
      }}
      className="pointer-events-none absolute bottom-[80px] z-25 flex justify-center px-2"
    >
      <div className="pointer-events-auto w-full max-w-[600px] glass-panel rounded-2xl p-3.5 border-cyan-400/35 shadow-2xl">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono-code font-semibold bg-cyan-500/20 text-cyan-300 border border-cyan-400/35 flex items-center gap-1">
            <Compass className="w-3 h-3" />
            {chapter.badge}
          </span>
          <span className="text-[11px] text-slate-400 font-mono-code">
            {chapterIndex + 1} / {total}
          </span>
        </div>

        <button
          type="button"
          onClick={stopOdysseyTour}
          className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800/70 transition cursor-pointer"
          title="Exit Guided Odyssey Tour"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <h3 className="font-display text-base font-bold text-white mt-1.5">{chapter.title}</h3>
      <p className="text-xs text-slate-200 leading-relaxed mt-1">{chapter.narrative}</p>

      <div className="mt-2.5 rounded-lg bg-cyan-950/45 border border-cyan-500/25 px-3 py-1.5 flex items-start gap-2 text-[11px] text-cyan-200">
        <Sparkles className="w-3.5 h-3.5 text-cyan-400 shrink-0 mt-0.5" />
        <span>{chapter.scientificInsight}</span>
      </div>

      <div className="mt-3 flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          {chapters.map((ch, idx) => (
            <button
              key={ch.id}
              type="button"
              onClick={() => setTourChapter(idx)}
              className={`h-1.5 rounded-full transition-all cursor-pointer ${
                idx === chapterIndex ? 'w-6 bg-cyan-400' : 'w-2 bg-slate-600 hover:bg-slate-400'
              }`}
              title={ch.title}
            />
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={chapterIndex === 0}
            onClick={() => setTourChapter(chapterIndex - 1)}
            className="px-2.5 py-1 rounded-lg text-xs bg-slate-800/90 hover:bg-slate-700 disabled:opacity-35 text-slate-200 flex items-center gap-1 transition cursor-pointer disabled:cursor-not-allowed"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            Prev
          </button>
          <button
            type="button"
            onClick={() => {
              if (chapterIndex + 1 < total) {
                setTourChapter(chapterIndex + 1);
              } else {
                stopOdysseyTour();
              }
            }}
            className="px-3 py-1 rounded-lg text-xs font-medium bg-cyan-500/25 hover:bg-cyan-500/35 border border-cyan-400/40 text-cyan-100 flex items-center gap-1 transition cursor-pointer"
          >
            {chapterIndex + 1 < total ? 'Next Chapter' : 'Finish Odyssey'}
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
      </div>
    </div>
  );
};
