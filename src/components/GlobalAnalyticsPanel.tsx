import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  CalendarRange,
  Compass,
  Layers,
} from 'lucide-react';
import {
  EvaluatedEarthRegion,
  PlanetarySite,
  VariableKey,
} from '../data/analocsDatabase';
import {
  HEATMAP_LEGEND_GRADIENT,
  needsLightTextOnSimilarity,
  sampleSimilarityCss,
} from '../utils/heatmapPalette';

interface GlobalAnalyticsPanelProps {
  evaluatedRegions: EvaluatedEarthRegion[];
  activeSite: PlanetarySite;
  selectedEarthId: string;
  onSelectEarth: (regionId: string) => void;
  durationDays: number;
}

type ScatterMode = 'geochem' | 'mobility' | 'radiative';
type YieldGroupBy = 'biome' | 'continent';

const MONTH_LABELS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export const GlobalAnalyticsPanel: React.FC<GlobalAnalyticsPanelProps> = ({
  evaluatedRegions,
  activeSite,
  selectedEarthId,
  onSelectEarth,
  durationDays,
}) => {
  const [hoveredCell, setHoveredCell] = useState<{
    regionName: string;
    monthLabel: string;
    windowLabel: string;
    similarityPct: number;
    passes: boolean;
    passingCount: number;
  } | null>(null);

  const [scatterMode, setScatterMode] = useState<ScatterMode>('geochem');
  const [hoveredScatterId, setHoveredScatterId] = useState<string | null>(null);
  const [yieldGroupBy, setYieldGroupBy] = useState<YieldGroupBy>('biome');

  // Top 12 ranked regions for the 12-month seasonal matrix
  const matrixRegions = useMemo(() => evaluatedRegions.slice(0, 12), [evaluatedRegions]);

  // Global monthly pass count across ALL filtered regions
  const monthlyGlobalPassCounts = useMemo(() => {
    const counts = Array.from({ length: 12 }, () => 0);
    for (const item of evaluatedRegions) {
      item.monthlySummaries.forEach((m, idx) => {
        if (m.anyPassesAllThresholds) counts[idx]++;
      });
    }
    return counts;
  }, [evaluatedRegions]);

  // Bottleneck & threshold sensitivity across all active enabled variables
  const variableDiagnostics = useMemo(() => {
    if (evaluatedRegions.length === 0) return [];
    const total = evaluatedRegions.length;

    const firstEvals = evaluatedRegions[0].bestWindow.variableEvaluations.filter((e) => e.enabled);
    if (firstEvals.length === 0) return [];

    const stats = firstEvals.map((ev) => ({
      key: ev.key,
      label: ev.label,
      shortLabel: ev.shortLabel,
      category: ev.category,
      passCount: 0,
      simSum: 0,
      bottleneckCount: 0,
      thresholdPct: ev.minThresholdPct,
    }));

    const byKey = new Map(stats.map((s) => [s.key, s]));

    for (const item of evaluatedRegions) {
      let minSim = Infinity;
      let minKey: VariableKey = firstEvals[0].key;
      for (const ev of item.bestWindow.variableEvaluations) {
        if (!ev.enabled) continue;
        const entry = byKey.get(ev.key);
        if (!entry) continue;
        if (ev.passesThreshold) entry.passCount++;
        entry.simSum += ev.similarityPct;
        if (ev.similarityPct < minSim) {
          minSim = ev.similarityPct;
          minKey = ev.key;
        }
      }
      const weakest = byKey.get(minKey);
      if (weakest) weakest.bottleneckCount++;
    }

    return stats
      .map((s) => ({
        ...s,
        passRatePct: (s.passCount / total) * 100,
        meanSimilarityPct: s.simSum / total,
      }))
      .sort((a, b) => {
        if (a.passRatePct !== b.passRatePct) return a.passRatePct - b.passRatePct;
        return a.meanSimilarityPct - b.meanSimilarityPct;
      });
  }, [evaluatedRegions]);

  // Parameter Space Scatter Data
  const scatterData = useMemo(() => {
    const targetMafic = (activeSite.metrics.feoPct ?? 0) + (activeSite.metrics.tio2Pct ?? 0);
    const points = evaluatedRegions.map((item) => {
      const m = item.region.metrics;
      const solarMean =
        item.bestWindow.variableEvaluations.find((e) => e.key === 'solarFluxWm2')?.earthValue ??
        m.solarFluxWm2 ??
        0;

      let x = m.sio2Pct ?? 0;
      let y = (m.feoPct ?? 0) + (m.tio2Pct ?? 0);
      if (scatterMode === 'mobility') {
        x = m.slopeDeg ?? 0;
        y = item.bestWindow.weightedSimilarityPct;
      } else if (scatterMode === 'radiative') {
        x = m.albedo ?? 0;
        y = solarMean;
      }

      return {
        item,
        x,
        y,
      };
    });

    const targetPoint =
      scatterMode === 'geochem'
        ? { x: activeSite.metrics.sio2Pct, y: targetMafic }
        : scatterMode === 'mobility'
          ? { x: activeSite.metrics.slopeDeg, y: 100 }
          : {
              x: activeSite.metrics.albedo,
              y:
                evaluatedRegions[0]?.bestWindow.variableEvaluations.find(
                  (e) => e.key === 'solarFluxWm2',
                )?.targetValue ?? activeSite.metrics.solarFluxWm2,
            };

    const allX = [...points.map((p) => p.x), targetPoint.x];
    const allY = [...points.map((p) => p.y), targetPoint.y];
    const minX = Math.min(...allX);
    const maxX = Math.max(...allX);
    const minY = Math.min(...allY);
    const maxY = Math.max(...allY);

    const padX = Math.max(0.05, (maxX - minX) * 0.14);
    const padY = Math.max(1, (maxY - minY) * 0.14);

    return {
      points,
      targetPoint,
      xDomain: [Math.max(0, minX - padX), maxX + padX] as [number, number],
      yDomain: [Math.max(0, minY - padY), maxY + padY] as [number, number],
      xLabel:
        scatterMode === 'geochem'
          ? 'Silica SiO₂ (%)'
          : scatterMode === 'mobility'
            ? 'Mean Terrain Slope (°)'
            : 'Surface Albedo (0–1)',
      yLabel:
        scatterMode === 'geochem'
          ? 'Mafic Oxides FeO + TiO₂ (%)'
          : scatterMode === 'mobility'
            ? 'Weighted Similarity (%)'
            : 'Window Solar Flux (W/m²)',
      xDecimals: scatterMode === 'radiative' ? 2 : 1,
      yDecimals: scatterMode === 'radiative' ? 0 : 1,
    };
  }, [evaluatedRegions, activeSite, scatterMode]);

  // Biome & Continental Yield Summary
  const yieldGroups = useMemo(() => {
    const map = new Map<
      string,
      {
        label: string;
        total: number;
        passing: number;
        simSum: number;
        topRegion: EvaluatedEarthRegion | null;
      }
    >();

    for (const item of evaluatedRegions) {
      const key =
        yieldGroupBy === 'biome' ? item.region.geologicalCategory : item.region.continent;
      const existing = map.get(key) ?? {
        label: key,
        total: 0,
        passing: 0,
        simSum: 0,
        topRegion: null,
      };
      existing.total++;
      if (item.status === 'meets') existing.passing++;
      existing.simSum += item.bestWindow.weightedSimilarityPct;
      if (
        !existing.topRegion ||
        item.bestWindow.weightedSimilarityPct >
          existing.topRegion.bestWindow.weightedSimilarityPct
      ) {
        existing.topRegion = item;
      }
      map.set(key, existing);
    }

    return Array.from(map.values())
      .map((g) => ({
        ...g,
        meanSimilarityPct: g.total > 0 ? g.simSum / g.total : 0,
      }))
      .sort((a, b) => {
        if (b.passing !== a.passing) return b.passing - a.passing;
        return b.meanSimilarityPct - a.meanSimilarityPct;
      });
  }, [evaluatedRegions, yieldGroupBy]);

  if (evaluatedRegions.length === 0) return null;

  const hoveredScatter =
    scatterData.points.find((p) => p.item.region.id === hoveredScatterId) ?? null;

  // Scatter SVG geometry
  const sw = 480;
  const sh = 240;
  const padL = 48;
  const padR = 16;
  const padT = 18;
  const padB = 34;
  const plotW = sw - padL - padR;
  const plotH = sh - padT - padB;

  const sx = (val: number) => {
    const [d0, d1] = scatterData.xDomain;
    return padL + ((val - d0) / Math.max(1e-6, d1 - d0)) * plotW;
  };
  const sy = (val: number) => {
    const [d0, d1] = scatterData.yDomain;
    return padT + plotH - ((val - d0) / Math.max(1e-6, d1 - d0)) * plotH;
  };

  return (
    <section className="space-y-5">
      {/* Row 1: 365-Day Seasonal Compatibility Matrix + Bottleneck Diagnostics */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[1.3fr_0.9fr]">
        {/* Seasonal Matrix Card */}
        <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-1.5">
                <CalendarRange className="h-4 w-4 text-violet-600" />
                <h3 className="text-sm font-semibold text-slate-900">
                  365-Day Seasonal Feasibility Matrix (Peak {durationDays}-Day Window per Month)
                </h3>
              </div>
              <p className="text-xs text-slate-500">
                Top {matrixRegions.length} terrestrial analogs across Jan–Dec · Dot (●) marks months passing all thresholds
              </p>
            </div>
            <div className="flex items-center gap-1.5 font-mono text-[10px] text-slate-500 tabular-nums">
              <span>0%</span>
              <div
                className="h-2 w-20 rounded-sm border border-slate-300"
                style={{ background: HEATMAP_LEGEND_GRADIENT }}
              />
              <span>100%</span>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-separate border-spacing-[2px] text-[11px] font-mono tabular-nums">
              <thead>
                <tr className="text-slate-500">
                  <th className="py-1 pr-2 text-left font-sans text-xs font-medium min-w-[140px]">
                    Earth Analog
                  </th>
                  {MONTH_LABELS.map((m) => (
                    <th key={m} className="px-0.5 py-1 text-center font-medium min-w-[34px]">
                      {m}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {matrixRegions.map((item) => {
                  const isSelected = item.region.id === selectedEarthId;
                  return (
                    <tr key={item.region.id}>
                      <td className="pr-2 py-0.5 text-left font-sans">
                        <button
                          type="button"
                          onClick={() => onSelectEarth(item.region.id)}
                          className={`w-full truncate text-left text-xs transition-colors cursor-pointer ${
                            isSelected
                              ? 'font-bold text-violet-700'
                              : 'font-medium text-slate-700 hover:text-slate-900'
                          }`}
                          title={`${item.region.name} (${item.region.country})`}
                        >
                          {item.region.name}
                        </button>
                      </td>
                      {item.monthlySummaries.map((ms) => {
                        const bg = sampleSimilarityCss(ms.peakWeightedSimilarityPct);
                        const lightText = needsLightTextOnSimilarity(ms.peakWeightedSimilarityPct);
                        return (
                          <td key={`${item.region.id}-${ms.monthIndex}`} className="p-0">
                            <button
                              type="button"
                              onClick={() => onSelectEarth(item.region.id)}
                              onMouseEnter={() =>
                                setHoveredCell({
                                  regionName: item.region.name,
                                  monthLabel: ms.monthLabel,
                                  windowLabel: ms.bestWindowLabel,
                                  similarityPct: ms.peakWeightedSimilarityPct,
                                  passes: ms.anyPassesAllThresholds,
                                  passingCount: ms.passingWindowCount,
                                })
                              }
                              onMouseLeave={() => setHoveredCell(null)}
                              style={{ backgroundColor: bg }}
                              className={`relative flex h-6 w-full items-center justify-center rounded-[2px] text-[10px] font-semibold transition-transform hover:scale-[1.04] cursor-pointer ${
                                lightText ? 'text-white' : 'text-slate-900'
                              } ${
                                isSelected ? 'ring-1 ring-slate-900/50' : ''
                              }`}
                            >
                              {Math.round(ms.peakWeightedSimilarityPct)}
                              {ms.anyPassesAllThresholds && (
                                <span
                                  className="absolute top-0.5 right-0.5 h-1.5 w-1.5 rounded-full bg-white shadow-xs"
                                  aria-label="Passes all thresholds"
                                />
                              )}
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}

                {/* Global Passing Count Footer Row */}
                <tr>
                  <td className="pt-2 pr-2 font-sans text-[11px] font-medium text-slate-500">
                    Global Passing Sites
                  </td>
                  {monthlyGlobalPassCounts.map((count, idx) => (
                    <td
                      key={`pass-count-${idx}`}
                      className={`pt-2 text-center text-[10px] font-semibold ${
                        count > 0 ? 'text-violet-700' : 'text-slate-400'
                      }`}
                    >
                      {count}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>

          <div className="min-h-[32px] rounded border border-slate-200 bg-slate-50 px-3 py-1.5 font-mono text-[11px] tabular-nums flex flex-wrap items-center justify-between gap-2">
            {hoveredCell ? (
              <>
                <span className="font-semibold text-slate-900">
                  {hoveredCell.regionName} · {hoveredCell.monthLabel}
                </span>
                <span className="text-slate-600">Peak Window: {hoveredCell.windowLabel}</span>
                <span
                  className={
                    hoveredCell.passes
                      ? 'font-semibold text-violet-700'
                      : 'font-semibold text-[#c84336]'
                  }
                >
                  {hoveredCell.similarityPct.toFixed(1)}% ·{' '}
                  {hoveredCell.passes
                    ? `● Passes (${hoveredCell.passingCount}d starts)`
                    : '▲ Below Threshold'}
                </span>
              </>
            ) : (
              <span className="text-slate-500">
                Hover any month cell to inspect seasonal campaign dates or click a row to load the site.
              </span>
            )}
          </div>
        </div>

        {/* Limiting-Factor Bottleneck Diagnostics */}
        <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
          <div>
            <div className="flex items-center gap-1.5">
              <BarChart3 className="h-4 w-4 text-[#e85d4f]" />
              <h3 className="text-sm font-semibold text-slate-900">
                Threshold Bottleneck &amp; Variable Sensitivity
              </h3>
            </div>
            <p className="text-xs text-slate-500">
              Variables ranked by % of terrestrial sites passing your active minimum thresholds
            </p>
          </div>

          <div className="space-y-2.5 pt-1">
            {variableDiagnostics.map((vd) => {
              const passRatio = Math.max(0, Math.min(100, vd.passRatePct));
              const isStrict = passRatio < 50;
              return (
                <div key={vd.key} className="space-y-1">
                  <div className="flex items-baseline justify-between gap-2 text-xs">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="font-semibold text-slate-800 truncate">{vd.shortLabel}</span>
                      <span className="font-mono text-[10px] text-slate-400">
                        ≥{vd.thresholdPct}%
                      </span>
                    </div>
                    <div className="font-mono text-[11px] tabular-nums shrink-0 flex items-center gap-2">
                      <span className="text-slate-500">
                        Mean {vd.meanSimilarityPct.toFixed(0)}%
                      </span>
                      <span
                        className={`font-semibold ${
                          isStrict ? 'text-[#c84336]' : 'text-violet-700'
                        }`}
                      >
                        {vd.passCount}/{evaluatedRegions.length} ({passRatio.toFixed(0)}%)
                      </span>
                    </div>
                  </div>
                  <div className="relative h-2 w-full overflow-hidden rounded-sm bg-slate-100 border border-slate-200">
                    <div
                      className={`h-full transition-all duration-150 ${
                        isStrict ? 'bg-[#fa8072]' : 'bg-violet-600'
                      }`}
                      style={{ width: `${passRatio}%` }}
                    />
                    <div
                      className="absolute top-0 bottom-0 w-0.5 bg-slate-900/70"
                      style={{ left: `${Math.min(100, vd.meanSimilarityPct)}%` }}
                      title={`Mean similarity across pool: ${vd.meanSimilarityPct.toFixed(1)}%`}
                    />
                  </div>
                  {vd.bottleneckCount > 0 && (
                    <div className="font-mono text-[10px] text-slate-500 tabular-nums">
                      Primary weakest-link variable for {vd.bottleneckCount} site(s)
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Row 2: Geochemical & Mobility Trade-Off Scatter + Biome & Continental Yield */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[1.3fr_0.9fr]">
        {/* 2D Parameter Space Scatter Explorer */}
        <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-1.5">
                <Compass className="h-4 w-4 text-violet-600" />
                <h3 className="text-sm font-semibold text-slate-900">
                  Parameter Space Clustering vs. {activeSite.name}
                </h3>
              </div>
              <p className="text-xs text-slate-500">
                Compare terrestrial compositional &amp; physical clustering relative to target crosshair
              </p>
            </div>

            <div className="flex items-center rounded border border-slate-200 bg-slate-100 p-0.5">
              {(
                [
                  { id: 'geochem', label: 'SiO₂ vs Mafic' },
                  { id: 'mobility', label: 'Slope vs Match' },
                  { id: 'radiative', label: 'Albedo vs Flux' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setScatterMode(tab.id)}
                  className={`rounded px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    scatterMode === tab.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded border border-slate-200 bg-slate-50/50 p-2">
            <svg viewBox={`0 0 ${sw} ${sh}`} className="w-full h-auto block">
              {/* Grid lines */}
              {[0, 0.25, 0.5, 0.75, 1].map((f) => {
                const gx = padL + f * plotW;
                const gy = padT + (1 - f) * plotH;
                const xv =
                  scatterData.xDomain[0] +
                  f * (scatterData.xDomain[1] - scatterData.xDomain[0]);
                const yv =
                  scatterData.yDomain[0] +
                  f * (scatterData.yDomain[1] - scatterData.yDomain[0]);
                return (
                  <g key={`grid-${f}`}>
                    <line
                      x1={gx}
                      y1={padT}
                      x2={gx}
                      y2={padT + plotH}
                      stroke="#e2e8f0"
                      strokeWidth={0.8}
                    />
                    <line
                      x1={padL}
                      y1={gy}
                      x2={padL + plotW}
                      y2={gy}
                      stroke="#e2e8f0"
                      strokeWidth={0.8}
                    />
                    <text
                      x={gx}
                      y={padT + plotH + 13}
                      textAnchor="middle"
                      className="fill-slate-500 font-mono text-[9px]"
                    >
                      {xv.toFixed(scatterData.xDecimals)}
                    </text>
                    <text
                      x={padL - 6}
                      y={gy + 3}
                      textAnchor="end"
                      className="fill-slate-500 font-mono text-[9px]"
                    >
                      {yv.toFixed(scatterData.yDecimals)}
                    </text>
                  </g>
                );
              })}

              {/* Axis Labels */}
              <text
                x={padL + plotW / 2}
                y={sh - 4}
                textAnchor="middle"
                className="fill-slate-600 font-mono text-[10px] font-medium"
              >
                {scatterData.xLabel}
              </text>
              <text
                x={12}
                y={padT + plotH / 2}
                textAnchor="middle"
                transform={`rotate(-90 12 ${padT + plotH / 2})`}
                className="fill-slate-600 font-mono text-[10px] font-medium"
              >
                {scatterData.yLabel}
              </text>

              {/* Target Site Crosshair Reference */}
              {(() => {
                const tx = sx(scatterData.targetPoint.x);
                const ty = sy(scatterData.targetPoint.y);
                return (
                  <g>
                    <line
                      x1={tx}
                      y1={padT}
                      x2={tx}
                      y2={padT + plotH}
                      stroke="#0f172a"
                      strokeWidth={1}
                      strokeDasharray="3 3"
                      strokeOpacity={0.35}
                    />
                    <line
                      x1={padL}
                      y1={ty}
                      x2={padL + plotW}
                      y2={ty}
                      stroke="#0f172a"
                      strokeWidth={1}
                      strokeDasharray="3 3"
                      strokeOpacity={0.35}
                    />
                    <polygon
                      points={`${tx},${ty - 6.5} ${tx + 6.5},${ty} ${tx},${ty + 6.5} ${tx - 6.5},${ty}`}
                      fill="#0f172a"
                      stroke="#ffffff"
                      strokeWidth={1.5}
                    />
                    <text
                      x={Math.min(padL + plotW - 44, tx + 8)}
                      y={Math.max(padT + 10, ty - 6)}
                      className="fill-slate-900 font-mono text-[9px] font-bold"
                    >
                      Target
                    </text>
                  </g>
                );
              })()}

              {/* Earth Region Scatter Points */}
              {scatterData.points.map(({ item, x, y }) => {
                const px = sx(x);
                const py = sy(y);
                const isSelected = item.region.id === selectedEarthId;
                const isHovered = item.region.id === hoveredScatterId;
                const meets = item.status === 'meets';

                return (
                  <g
                    key={item.region.id}
                    transform={`translate(${px}, ${py})`}
                    className="cursor-pointer"
                    onClick={() => onSelectEarth(item.region.id)}
                    onMouseEnter={() => setHoveredScatterId(item.region.id)}
                    onMouseLeave={() => setHoveredScatterId(null)}
                  >
                    {isSelected && (
                      <>
                        <circle
                          r={9}
                          fill="none"
                          stroke="#ffffff"
                          strokeWidth={3}
                        />
                        <circle
                          r={9}
                          fill="none"
                          stroke="#0f172a"
                          strokeWidth={1.8}
                          strokeDasharray="2.5 2"
                        />
                      </>
                    )}
                    {meets ? (
                      <circle
                        r={isSelected || isHovered ? 5.2 : 3.8}
                        fill="#7c3aed"
                        fillOpacity={0.88}
                        stroke="#ffffff"
                        strokeWidth={1.2}
                      />
                    ) : (
                      <polygon
                        points="0,-4.6 4.2,3.5 -4.2,3.5"
                        transform={isSelected || isHovered ? 'scale(1.22)' : 'scale(0.95)'}
                        fill="#e85d4f"
                        fillOpacity={0.88}
                        stroke="#ffffff"
                        strokeWidth={1}
                      />
                    )}
                  </g>
                );
              })}
            </svg>
          </div>

          <div className="min-h-[32px] rounded border border-slate-200 bg-slate-50 px-3 py-1.5 font-mono text-[11px] tabular-nums flex flex-wrap items-center justify-between gap-2">
            {hoveredScatter ? (
              <>
                <span className="font-semibold text-slate-900">
                  {hoveredScatter.item.region.name} ({hoveredScatter.item.region.geologicalCategory})
                </span>
                <span className="text-slate-600">
                  X={hoveredScatter.x.toFixed(scatterData.xDecimals)} · Y=
                  {hoveredScatter.y.toFixed(scatterData.yDecimals)}
                </span>
                <span
                  className={
                    hoveredScatter.item.status === 'meets'
                      ? 'font-semibold text-violet-700'
                      : 'font-semibold text-[#c84336]'
                  }
                >
                  {hoveredScatter.item.bestWindow.weightedSimilarityPct.toFixed(1)}%
                </span>
              </>
            ) : (
              <>
                <span className="text-slate-500">
                  ◆ {activeSite.name}: X={scatterData.targetPoint.x.toFixed(scatterData.xDecimals)} · Y=
                  {scatterData.targetPoint.y.toFixed(scatterData.yDecimals)}
                </span>
                <span className="text-slate-500">Click any plotted site to inspect</span>
              </>
            )}
          </div>
        </div>

        {/* Geological Biome & Continental Yield */}
        <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-1.5">
                <Layers className="h-4 w-4 text-violet-600" />
                <h3 className="text-sm font-semibold text-slate-900">
                  Analog Yield by {yieldGroupBy === 'biome' ? 'Geological Biome' : 'Continent'}
                </h3>
              </div>
              <p className="text-xs text-slate-500">
                Mean compatibility and top representative region per group
              </p>
            </div>

            <div className="flex items-center rounded border border-slate-200 bg-slate-100 p-0.5">
              <button
                type="button"
                onClick={() => setYieldGroupBy('biome')}
                className={`rounded px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                  yieldGroupBy === 'biome'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Biome
              </button>
              <button
                type="button"
                onClick={() => setYieldGroupBy('continent')}
                className={`rounded px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                  yieldGroupBy === 'continent'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Continent
              </button>
            </div>
          </div>

          <div className="space-y-2.5 pt-1">
            {yieldGroups.map((g) => (
              <div
                key={g.label}
                className="rounded-lg border border-slate-200 bg-slate-50/60 p-2.5 space-y-1.5"
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-900 truncate">{g.label}</span>
                  <div className="font-mono text-[11px] tabular-nums shrink-0 flex items-center gap-2">
                    <span
                      className={
                        g.passing > 0 ? 'font-semibold text-violet-700' : 'text-[#c84336]'
                      }
                    >
                      {g.passing}/{g.total} pass
                    </span>
                    <span className="text-slate-600">Mean {g.meanSimilarityPct.toFixed(1)}%</span>
                  </div>
                </div>

                <div className="h-1.5 w-full overflow-hidden rounded-sm bg-slate-200">
                  <div
                    className="h-full transition-all duration-150"
                    style={{
                      width: `${Math.min(100, Math.max(0, g.meanSimilarityPct))}%`,
                      backgroundColor: sampleSimilarityCss(g.meanSimilarityPct),
                    }}
                  />
                </div>

                {g.topRegion && (
                  <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
                    <button
                      type="button"
                      onClick={() => onSelectEarth(g.topRegion!.region.id)}
                      className="text-slate-600 hover:text-violet-700 hover:underline truncate text-left cursor-pointer"
                    >
                      Top: {g.topRegion.region.name} ({g.topRegion.region.country})
                    </button>
                    <span className="font-semibold text-slate-800 shrink-0 ml-2">
                      {g.topRegion.bestWindow.weightedSimilarityPct.toFixed(1)}%
                    </span>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};
