import React, { useEffect, useRef, useState } from 'react';
import type { PaeData } from '../types/molecular';

interface PaeHeatmapCanvasProps {
  paeData: PaeData;
  highlightedRange: [number, number] | null;
  onSelectRange: (range: [number, number] | null) => void;
}

/**
 * Maps PAE (0..31.75 Å) to an authentic high-contrast dark-emerald -> teal -> pale-mint/slate colormap.
 */
function paeValueToRgb(err: number, maxErr = 31.75): [number, number, number] {
  const t = Math.max(0, Math.min(1, err / maxErr));
  if (t < 0.25) {
    // 0 - 8 Å: Deep forest emerald (#065f46) -> vibrant emerald (#10b981)
    const u = t / 0.25;
    return [Math.round(6 + 10 * u), Math.round(78 + 95 * u), Math.round(59 + 70 * u)];
  }
  if (t < 0.58) {
    // 8 - 18 Å: Emerald -> muted cyan-teal (#47888f)
    const u = (t - 0.25) / 0.33;
    return [Math.round(16 + 55 * u), Math.round(173 - 35 * u), Math.round(129 + 14 * u)];
  }
  // 18 - 31.75 Å: Muted teal -> dark slate-ivory (#1e293b / #334155) for dark-UI clarity
  const u = (t - 0.58) / 0.42;
  return [Math.round(71 - 41 * u), Math.round(138 - 97 * u), Math.round(143 - 84 * u)];
}

export const PaeHeatmapCanvas: React.FC<PaeHeatmapCanvasProps> = ({
  paeData,
  highlightedRange,
  onSelectRange,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [hoverCell, setHoverCell] = useState<{ x: number; y: number; err: number } | null>(null);

  const CANVAS_PX = 216;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const n = paeData.matrix.length;
    if (n === 0) return;

    const img = ctx.createImageData(CANVAS_PX, CANVAS_PX);
    const data = img.data;

    for (let py = 0; py < CANVAS_PX; py++) {
      const rIdx = Math.min(n - 1, Math.floor((py / CANVAS_PX) * n));
      const row = paeData.matrix[rIdx];
      for (let px = 0; px < CANVAS_PX; px++) {
        const cIdx = Math.min(n - 1, Math.floor((px / CANVAS_PX) * n));
        const val = row?.[cIdx] ?? 30;
        const [r, g, b] = paeValueToRgb(val, paeData.maxError);
        const offset = (py * CANVAS_PX + px) * 4;
        data[offset] = r;
        data[offset + 1] = g;
        data[offset + 2] = b;
        data[offset + 3] = 255;
      }
    }

    ctx.putImageData(img, 0, 0);

    // Overlay detected rigid domain boundary boxes
    for (const dom of paeData.domains) {
      const x0 = ((dom.startResidue - 1) / n) * CANVAS_PX;
      const x1 = (dom.endResidue / n) * CANVAS_PX;
      const w = Math.max(4, x1 - x0);

      const isSelected =
        highlightedRange &&
        Math.abs(highlightedRange[0] - dom.startResidue) <= 4 &&
        Math.abs(highlightedRange[1] - dom.endResidue) <= 4;

      ctx.save();
      ctx.strokeStyle = isSelected ? '#38bdf8' : 'rgba(250, 204, 21, 0.82)';
      ctx.lineWidth = isSelected ? 2.2 : 1.3;
      ctx.setLineDash(isSelected ? [] : [4, 3]);
      ctx.strokeRect(x0, x0, w, w);
      ctx.restore();
    }
  }, [paeData, highlightedRange]);

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const u = Math.max(0, Math.min(0.999, (e.clientX - rect.left) / rect.width));
    const v = Math.max(0, Math.min(0.999, (e.clientY - rect.top) / rect.height));
    const n = paeData.matrix.length;
    if (n === 0) return;

    const col = Math.floor(u * n);
    const row = Math.floor(v * n);
    const err = paeData.matrix[row]?.[col] ?? 0;
    setHoverCell({ x: col + 1, y: row + 1, err: Number(err.toFixed(1)) });
  };

  const handleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const u = Math.max(0, Math.min(0.999, (e.clientX - rect.left) / rect.width));
    const n = paeData.matrix.length;
    if (n === 0) return;
    const clickedRes = Math.floor(u * n) + 1;

    // Check if inside one of the detected rigid domains
    const hitDom = paeData.domains.find(
      (d) => clickedRes >= d.startResidue && clickedRes <= d.endResidue,
    );
    if (hitDom) {
      onSelectRange([hitDom.startResidue, hitDom.endResidue]);
    } else {
      const halfWin = Math.max(12, Math.round(n * 0.06));
      onSelectRange([Math.max(1, clickedRes - halfWin), Math.min(n, clickedRes + halfWin)]);
    }
  };

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between text-[11px] text-slate-400">
        <span>2D Predicted Aligned Error (PAE)</span>
        <span className="font-mono-code text-emerald-400">
          {hoverCell ? `Res ${hoverCell.y} → ${hoverCell.x}: ${hoverCell.err} Å` : 'Click block → 3D focus'}
        </span>
      </div>

      <div className="flex items-start gap-3">
        <div className="relative rounded-lg overflow-hidden border border-slate-700/70 shadow-inner bg-slate-950 shrink-0">
          <canvas
            ref={canvasRef}
            width={CANVAS_PX}
            height={CANVAS_PX}
            onPointerMove={handlePointerMove}
            onPointerLeave={() => setHoverCell(null)}
            onClick={handleClick}
            className="w-[184px] h-[184px] cursor-crosshair block"
          />
        </div>

        <div className="flex-1 min-w-0 space-y-2">
          <div className="text-[11px] text-slate-300 leading-relaxed">
            {paeData.interDomainSummary}
          </div>

          {/* Colorbar scale */}
          <div className="space-y-1 pt-1">
            <div
              className="h-2 rounded-full w-full"
              style={{
                background: 'linear-gradient(90deg, #065f46 0%, #10b981 28%, #47888f 60%, #1e293b 100%)',
              }}
            />
            <div className="flex justify-between text-[10px] font-mono-code text-slate-400">
              <span>0 Å (Rigid)</span>
              <span>15 Å</span>
              <span>31 Å</span>
            </div>
          </div>

          {highlightedRange && (
            <button
              type="button"
              onClick={() => onSelectRange(null)}
              className="text-[11px] text-cyan-400 hover:text-cyan-300 underline cursor-pointer"
            >
              Clear 3D region spotlight
            </button>
          )}
        </div>
      </div>

      {paeData.domains.length > 0 && (
        <div className="flex flex-wrap gap-1.5 pt-0.5">
          {paeData.domains.map((dom) => {
            const active =
              highlightedRange &&
              highlightedRange[0] === dom.startResidue &&
              highlightedRange[1] === dom.endResidue;
            return (
              <button
                key={dom.id}
                type="button"
                onClick={() => onSelectRange(active ? null : [dom.startResidue, dom.endResidue])}
                className={`px-2 py-1 rounded-md text-[11px] font-mono-code transition border cursor-pointer ${
                  active
                    ? 'bg-cyan-500/25 border-cyan-400 text-cyan-200'
                    : 'bg-slate-900/80 border-slate-700/70 text-slate-300 hover:border-amber-400/60'
                }`}
              >
                D{dom.id}: {dom.startResidue}–{dom.endResidue} ({dom.meanIntraPae} Å)
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
