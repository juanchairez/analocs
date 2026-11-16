import React, { useState } from 'react';
import { VariableEvaluation } from '../data/analocsDatabase';

interface RadarComparisonChartProps {
  evaluations: VariableEvaluation[];
  earthName: string;
  targetName: string;
}

export const RadarComparisonChart: React.FC<RadarComparisonChartProps> = ({
  evaluations,
  earthName,
  targetName,
}) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const activeEvals = evaluations.filter((e) => e.enabled);
  const size = 340;
  const cx = size / 2;
  const cy = size / 2;
  const maxR = 112;
  const count = activeEvals.length;

  const pointAt = (index: number, pct: number): { x: number; y: number } => {
    const angle = (index / Math.max(1, count)) * Math.PI * 2 - Math.PI / 2;
    const r = (Math.max(0, Math.min(100, pct)) / 100) * maxR;
    return {
      x: cx + Math.cos(angle) * r,
      y: cy + Math.sin(angle) * r,
    };
  };

  const polygonPoints = (values: number[]) =>
    values
      .map((val, idx) => {
        const pt = pointAt(idx, val);
        return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
      })
      .join(' ');

  const similarityPts = polygonPoints(activeEvals.map((e) => e.similarityPct));
  const thresholdPts = polygonPoints(activeEvals.map((e) => e.minThresholdPct));

  const rings = [25, 50, 75, 100];
  const hovered = hoveredIdx !== null ? activeEvals[hoveredIdx] : null;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">
            {count}-Variable Similarity vs. Threshold Envelope
          </h3>
          <p className="text-xs text-slate-500">
            {earthName} matched against {targetName}
          </p>
        </div>
        <div className="flex items-center gap-4 text-xs text-slate-600 font-mono">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 bg-violet-500/25 border border-violet-600" />
            Similarity (%)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-0.5 w-3.5 border-t-2 border-dashed border-[#e85d4f]" />
            Min Threshold (%)
          </span>
        </div>
      </div>

      {count < 3 ? (
        <div className="flex h-[260px] items-center justify-center rounded border border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
          Enable at least 3 active variables in Step 04 to render the multi-axis similarity radar envelope.
        </div>
      ) : (
        <div className="relative flex items-center justify-center">
          <svg
            viewBox={`0 0 ${size} ${size}`}
            className="w-full max-w-[350px] h-auto overflow-visible"
            role="img"
            aria-label={`${count}-variable similarity radar chart`}
          >
            {/* Concentric grid polygons */}
            {rings.map((ring) => (
              <polygon
                key={ring}
                points={polygonPoints(Array(count).fill(ring))}
                fill="none"
                stroke="#e2e8f0"
                strokeWidth={ring === 100 ? 1.2 : 0.9}
              />
            ))}

            {/* Ring scale labels */}
            {rings.map((ring) => (
              <text
                key={`lbl-${ring}`}
                x={cx + 4}
                y={cy - (ring / 100) * maxR + 3}
                className="fill-slate-400 text-[9px] font-mono"
              >
                {ring}%
              </text>
            ))}

            {/* Radial axes */}
            {activeEvals.map((ev, idx) => {
              const outer = pointAt(idx, 100);
              const labelPos = pointAt(idx, 121);
              const anchor =
                Math.abs(labelPos.x - cx) < 12
                  ? 'middle'
                  : labelPos.x > cx
                    ? 'start'
                    : 'end';
              return (
                <g key={ev.key}>
                  <line
                    x1={cx}
                    y1={cy}
                    x2={outer.x}
                    y2={outer.y}
                    stroke="#cbd5e1"
                    strokeWidth={0.9}
                  />
                  <text
                    x={labelPos.x}
                    y={labelPos.y + 3}
                    textAnchor={anchor}
                    className={`text-[10px] font-mono ${
                      ev.passesThreshold ? 'fill-slate-700 font-medium' : 'fill-[#c84336] font-semibold'
                    }`}
                  >
                    {ev.shortLabel}
                  </text>
                </g>
              );
            })}

            {/* Threshold Boundary Polygon */}
            <polygon
              points={thresholdPts}
              fill="rgba(250, 128, 114, 0.08)"
              stroke="#e85d4f"
              strokeWidth={1.6}
              strokeDasharray="4 3"
            />

            {/* Computed Similarity Polygon */}
            <polygon
              points={similarityPts}
              fill="rgba(139, 92, 246, 0.22)"
              stroke="#7c3aed"
              strokeWidth={2}
            />

            {/* Interactive Vertex Nodes */}
            {activeEvals.map((ev, idx) => {
              const pt = pointAt(idx, ev.similarityPct);
              const isHovered = hoveredIdx === idx;
              return (
                <g key={`pt-${ev.key}`}>
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r={isHovered ? 5.5 : 3.8}
                    fill={ev.passesThreshold ? '#7c3aed' : '#e85d4f'}
                    stroke="#ffffff"
                    strokeWidth={1.5}
                  />
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r={14}
                    fill="transparent"
                    className="cursor-pointer"
                    onMouseEnter={() => setHoveredIdx(idx)}
                    onMouseLeave={() => setHoveredIdx(null)}
                  />
                </g>
              );
            })}
          </svg>
        </div>
      )}

      {/* Hover / Selected Axis Readout Strip */}
      <div className="min-h-[38px] rounded border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-mono tabular-nums flex flex-wrap items-center justify-between gap-2">
        {hovered ? (
          <>
            <span className="font-semibold text-slate-900">{hovered.label}</span>
            <span className="text-slate-600">
              Earth: {hovered.earthValue} {hovered.unit} · Target: {hovered.targetValue} {hovered.unit}
            </span>
            <span className={hovered.passesThreshold ? 'text-violet-700 font-semibold' : 'text-[#c84336] font-semibold'}>
              Sim {hovered.similarityPct.toFixed(1)}% (Min {hovered.minThresholdPct}%)
            </span>
          </>
        ) : (
          <span className="text-slate-500">
            Hover any radar vertex to inspect variable Earth vs. Target calibration values.
          </span>
        )}
      </div>
    </div>
  );
};
