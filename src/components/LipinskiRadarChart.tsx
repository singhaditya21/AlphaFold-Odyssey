import React, { useState } from 'react';
import type { LipinskiProperties } from '../types/bioactivity';

interface LipinskiRadarChartProps {
  moleculeName: string;
  moleculeChemblId: string;
  imageUrl: string;
  properties: LipinskiProperties;
}

interface AxisSpec {
  label: string;
  unit: string;
  value: number;
  ro5Max: number;
  scaleMax: number;
}

export const LipinskiRadarChart: React.FC<LipinskiRadarChartProps> = ({
  moleculeName,
  moleculeChemblId,
  imageUrl,
  properties,
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  const axes: AxisSpec[] = [
    { label: 'MW', unit: 'Da', value: properties.molecularWeight ?? 0, ro5Max: 500, scaleMax: 750 },
    { label: 'ALogP', unit: '', value: Math.max(0, properties.alogp ?? 0), ro5Max: 5, scaleMax: 7.5 },
    { label: 'TPSA', unit: 'Å²', value: properties.psa ?? 0, ro5Max: 140, scaleMax: 200 },
    { label: 'HBA', unit: '', value: properties.hba ?? 0, ro5Max: 10, scaleMax: 14 },
    { label: 'HBD', unit: '', value: properties.hbd ?? 0, ro5Max: 5, scaleMax: 8 },
    { label: 'RotB', unit: '', value: properties.rotatableBonds ?? 0, ro5Max: 10, scaleMax: 15 },
  ];

  const cx = 74;
  const cy = 74;
  const radius = 52;

  const pointFor = (idx: number, norm: number): [number, number] => {
    const angle = -Math.PI / 2 + (idx * Math.PI * 2) / axes.length;
    const r = Math.max(0.06, Math.min(1.08, norm)) * radius;
    return [cx + Math.cos(angle) * r, cy + Math.sin(angle) * r];
  };

  const ro5Points = axes
    .map((a, i) => pointFor(i, a.ro5Max / a.scaleMax).join(','))
    .join(' ');

  const compoundPoints = axes
    .map((a, i) => pointFor(i, a.value / a.scaleMax).join(','))
    .join(' ');

  const violations = properties.numRo5Violations ?? 0;

  return (
    <div className="rounded-xl bg-slate-900/75 border border-slate-800/90 p-3 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="text-xs font-semibold text-slate-100 truncate">{moleculeName}</div>
          <div className="text-[11px] font-mono-code text-slate-400">
            {moleculeChemblId}
            {properties.fullMolFormula ? ` · ${properties.fullMolFormula}` : ''}
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {properties.qedWeighted !== null && (
            <span className="px-2 py-0.5 rounded-full text-[10px] font-mono-code bg-indigo-500/20 text-indigo-300 border border-indigo-400/30">
              QED {properties.qedWeighted.toFixed(2)}
            </span>
          )}
          <span
            className={`px-2 py-0.5 rounded-full text-[10px] font-mono-code border ${
              violations === 0
                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30'
                : violations === 1
                  ? 'bg-amber-500/15 text-amber-300 border-amber-400/30'
                  : 'bg-rose-500/15 text-rose-300 border-rose-400/30'
            }`}
          >
            Ro5: {violations} viol.
          </span>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2.5 items-center">
        {/* 2D Chemical Structure SVG from EBI ChEMBL */}
        <div className="h-[138px] rounded-lg bg-white/95 p-2 flex items-center justify-center overflow-hidden border border-slate-700/50">
          {!imgFailed ? (
            <img
              key={imageUrl}
              src={imageUrl}
              alt={`${moleculeName} 2D chemical structure`}
              onError={() => setImgFailed(true)}
              className="max-h-full max-w-full object-contain"
            />
          ) : (
            <div className="text-center text-slate-700 text-xs font-mono-code px-2">
              <div className="font-bold">{moleculeName}</div>
              <div className="text-[10px] mt-1">{properties.fullMolFormula ?? moleculeChemblId}</div>
            </div>
          )}
        </div>

        {/* 6-Axis Lipinski / Veber Physicochemical Radar */}
        <div className="flex items-center justify-center">
          <svg viewBox="0 0 148 148" className="w-[142px] h-[142px]">
            {/* Concentric hexagon rings */}
            {[0.33, 0.66, 1.0].map((ring) => (
              <polygon
                key={ring}
                points={axes.map((_, i) => pointFor(i, ring).join(',')).join(' ')}
                fill="none"
                stroke="rgba(148, 163, 184, 0.18)"
                strokeWidth="0.8"
              />
            ))}

            {/* Spokes & Axis Labels */}
            {axes.map((axis, i) => {
              const [xEnd, yEnd] = pointFor(i, 1.0);
              const [xLbl, yLbl] = pointFor(i, 1.24);
              return (
                <g key={axis.label}>
                  <line
                    x1={cx}
                    y1={cy}
                    x2={xEnd}
                    y2={yEnd}
                    stroke="rgba(148, 163, 184, 0.22)"
                    strokeWidth="0.8"
                  />
                  <text
                    x={xLbl}
                    y={yLbl}
                    textAnchor="middle"
                    dominantBaseline="middle"
                    className="fill-slate-400 text-[8.5px] font-mono-code"
                  >
                    {axis.label}
                  </text>
                </g>
              );
            })}

            {/* Oral Ro5 Ideal Envelope */}
            <polygon
              points={ro5Points}
              fill="rgba(16, 185, 129, 0.10)"
              stroke="rgba(16, 185, 129, 0.55)"
              strokeWidth="1"
              strokeDasharray="3 2"
            />

            {/* Compound Physicochemical Profile */}
            <polygon
              points={compoundPoints}
              fill="rgba(56, 189, 248, 0.28)"
              stroke="#38bdf8"
              strokeWidth="1.6"
            />

            {axes.map((a, i) => {
              const [px, py] = pointFor(i, a.value / a.scaleMax);
              return <circle key={a.label} cx={px} cy={py} r="2.2" fill="#38bdf8" />;
            })}
          </svg>
        </div>
      </div>

      {/* Quantitative Property Readout Strip */}
      <div className="grid grid-cols-3 gap-1.5 text-[10px] font-mono-code">
        <div className="rounded bg-slate-950/70 px-2 py-1 text-slate-300">
          <span className="text-slate-500">MW:</span> {properties.molecularWeight ?? '—'}
        </div>
        <div className="rounded bg-slate-950/70 px-2 py-1 text-slate-300">
          <span className="text-slate-500">ALogP:</span> {properties.alogp ?? '—'}
        </div>
        <div className="rounded bg-slate-950/70 px-2 py-1 text-slate-300">
          <span className="text-slate-500">TPSA:</span> {properties.psa ?? '—'}
        </div>
        <div className="rounded bg-slate-950/70 px-2 py-1 text-slate-300">
          <span className="text-slate-500">HBA:</span> {properties.hba ?? '—'}
        </div>
        <div className="rounded bg-slate-950/70 px-2 py-1 text-slate-300">
          <span className="text-slate-500">HBD:</span> {properties.hbd ?? '—'}
        </div>
        <div className="rounded bg-slate-950/70 px-2 py-1 text-slate-300">
          <span className="text-slate-500">RotB:</span> {properties.rotatableBonds ?? '—'}
        </div>
      </div>
    </div>
  );
};
