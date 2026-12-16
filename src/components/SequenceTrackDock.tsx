import * as THREE from 'three';
import React, { useMemo, useState } from 'react';
import { resolveResidueColor } from '../engine/geometry/colorPalettes';
import { useOdysseyStore } from '../store/useOdysseyStore';

const tmpColor = new THREE.Color();

export const SequenceTrackDock: React.FC = () => {
  const activeModel = useOdysseyStore((s) => s.activeModel);
  const colorScheme = useOdysseyStore((s) => s.colorScheme);
  const selectedResidueIndex = useOdysseyStore((s) => s.selectedResidueIndex);
  const hoverInfo = useOdysseyStore((s) => s.hoverInfo);
  const selectResidue = useOdysseyStore((s) => s.selectResidue);

  const [selectedChainId, setSelectedChainId] = useState<string | null>(null);

  const activeChain = useMemo(() => {
    if (!activeModel || activeModel.chains.length === 0) return null;
    return (
      activeModel.chains.find((c) => c.id === selectedChainId) ?? activeModel.chains[0]
    );
  }, [activeModel, selectedChainId]);

  const residueColors = useMemo(() => {
    if (!activeModel || !activeChain) return [];
    return activeChain.residueIndices.map((rIdx) => {
      const res = activeModel.residues[rIdx];
      resolveResidueColor(res, activeModel, colorScheme, tmpColor);
      return `#${tmpColor.getHexString()}`;
    });
  }, [activeModel, activeChain, colorScheme]);

  if (!activeModel || !activeChain) return null;

  return (
    <footer className="absolute bottom-3 left-3 right-3 z-20 glass-panel rounded-xl px-3 py-2 flex items-center gap-3">
      {/* Chain Switcher */}
      <div className="flex items-center gap-1.5 shrink-0 border-r border-slate-800 pr-3">
        <span className="text-[10px] font-mono-code uppercase text-slate-400 hidden sm:inline">
          Sequence
        </span>
        {activeModel.chains.slice(0, 6).map((ch) => {
          const isCurrent = ch.id === activeChain.id;
          return (
            <button
              key={ch.id}
              type="button"
              onClick={() => setSelectedChainId(ch.id)}
              className={`px-2 py-0.5 rounded text-[11px] font-mono-code transition cursor-pointer ${
                isCurrent
                  ? 'bg-cyan-500/25 text-cyan-200 border border-cyan-400/45'
                  : 'bg-slate-900/80 text-slate-400 hover:text-slate-200'
              }`}
            >
              {ch.id} ({ch.residueIndices.length})
            </button>
          );
        })}
      </div>

      {/* Scrollable 1D Polypeptide Track */}
      <div className="flex-1 overflow-x-auto overflow-y-hidden whitespace-nowrap py-0.5">
        <div className="inline-flex items-end gap-[2px]">
          {activeChain.residueIndices.map((rIdx, i) => {
            const res = activeModel.residues[rIdx];
            const isSelected = selectedResidueIndex === rIdx;
            const isHovered = hoverInfo?.residueIndex === rIdx;
            const showTick = i === 0 || res.resSeq % 20 === 0;

            return (
              <button
                key={rIdx}
                type="button"
                onClick={() => selectResidue(rIdx, true)}
                title={`${res.resName} ${res.resSeq} (Chain ${res.chainId}) · ${
                  activeModel.source === 'alphafold' ? 'pLDDT' : 'B-Factor'
                }: ${res.plddt.toFixed(1)}${res.isPocket ? ' · Binding Pocket' : ''}`}
                className={`group relative flex flex-col items-center px-[3px] pt-2 pb-0.5 rounded transition cursor-pointer ${
                  isSelected || isHovered ? 'bg-cyan-500/30 scale-110 z-10' : 'hover:bg-slate-800/80'
                }`}
              >
                {showTick && (
                  <span className="absolute -top-0.5 left-0 text-[8px] font-mono-code text-slate-500 pointer-events-none">
                    {res.resSeq}
                  </span>
                )}
                {res.isPocket && (
                  <span className="w-1 h-1 rounded-full bg-emerald-400 mb-0.5" />
                )}
                <span className="font-mono-code text-[11px] leading-none font-semibold text-slate-200">
                  {res.singleLetter}
                </span>
                <span
                  className="w-full h-[3px] rounded-full mt-0.5"
                  style={{ backgroundColor: residueColors[i] }}
                />
              </button>
            );
          })}
        </div>
      </div>
    </footer>
  );
};
