import React, { useMemo, useState } from 'react';
import {
  CompatibleSeason,
  EarthAnalogRegion,
  PlanetarySite,
  VariableDefinition,
  WindowMatch,
  dayOfYearToLabel,
} from '../data/analocsDatabase';

interface DiurnalCycleChartProps {
  windowMatch: WindowMatch;
  earthRegion: EarthAnalogRegion;
  targetSite: PlanetarySite;
  compatibleSeasons: CompatibleSeason[];
  dynamicVariables: VariableDefinition[];
}

export const DiurnalCycleChart: React.FC<DiurnalCycleChartProps> = ({
  windowMatch,
  earthRegion,
  targetSite,
  compatibleSeasons,
  dynamicVariables,
}) => {
  const [chartMode, setChartMode] = useState<'year365' | 'windowD'>('year365');
  const [selectedVarKey, setSelectedVarKey] = useState<string>(
    dynamicVariables[0]?.key ?? 'solarFluxWm2',
  );
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const activeVarDef = useMemo(() => {
    return (
      dynamicVariables.find((v) => v.key === selectedVarKey) ??
      dynamicVariables[0] ?? {
        key: 'solarFluxWm2',
        label: 'Daily Solar Flux',
        shortLabel: 'Solar Flux',
        unit: 'W/m²',
        decimals: 1,
      }
    );
  }, [dynamicVariables, selectedVarKey]);

  // Extract 365d annual series for Earth + baseline target reference
  const annualEarthSeries = useMemo(() => {
    const key = activeVarDef.key;
    if (key === 'solarFluxWm2') return earthRegion.dailySolarFluxWm2;
    if (key === 'minTempK') return earthRegion.dailyMinTempK;
    const custom = earthRegion.dailySeries?.[key];
    if (custom && custom.length > 0) return custom;
    const fallback = Number(earthRegion.metrics[key] ?? 0);
    return Array.from({ length: 365 }, () => fallback);
  }, [activeVarDef.key, earthRegion]);

  // Extract D-day window comparison series
  const { earthWindowSeries, targetWindowSeries, targetBaselineMean } = useMemo(() => {
    const key = activeVarDef.key;
    const eWin =
      windowMatch.earthWindowDynamicSeries?.[key] ??
      (key === 'minTempK' ? windowMatch.earthWindowTempSeries : windowMatch.earthWindowSolarSeries);
    const tWin =
      windowMatch.targetWindowDynamicSeries?.[key] ??
      (key === 'minTempK' ? windowMatch.targetWindowTempSeries : windowMatch.targetWindowSolarSeries);
    const evalEntry = windowMatch.variableEvaluations.find((ev) => ev.key === key);
    const baseline =
      evalEntry?.targetValue ??
      (tWin.length > 0 ? tWin.reduce((a, b) => a + b, 0) / tWin.length : Number(targetSite.metrics[key] ?? 0));
    return {
      earthWindowSeries: eWin,
      targetWindowSeries: tWin,
      targetBaselineMean: baseline,
    };
  }, [activeVarDef.key, windowMatch, targetSite.metrics]);

  const width = 660;
  const height = 240;
  const padL = 54;
  const padR = 18;
  const padT = 22;
  const padB = 30;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const isYearMode = chartMode === 'year365';
  const primarySeries = isYearMode ? annualEarthSeries : earthWindowSeries;
  const secondarySeries = isYearMode
    ? Array.from({ length: annualEarthSeries.length }, () => targetBaselineMean)
    : targetWindowSeries;

  const allVals = [...primarySeries, ...secondarySeries];
  const rawMin = Math.min(...allVals);
  const rawMax = Math.max(...allVals);
  const padVal = Math.max((rawMax - rawMin) * 0.16, rawMax > 20 ? 6 : 0.06);
  const minY = Math.max(0, rawMin - padVal);
  const maxY = rawMax + padVal;
  const spanY = Math.max(1e-4, maxY - minY);

  const count = primarySeries.length;
  const xForIdx = (idx: number) =>
    count <= 1 ? padL + plotW / 2 : padL + (idx / (count - 1)) * plotW;
  const yForVal = (val: number) => padT + plotH - ((val - minY) / spanY) * plotH;

  // Build SVG polyline path (decimate slightly for year view if 365 pts for crisp stroke)
  const earthPath = useMemo(() => {
    return primarySeries
      .map((val, idx) => `${idx === 0 ? 'M' : 'L'} ${xForIdx(idx).toFixed(1)} ${yForVal(val).toFixed(1)}`)
      .join(' ');
  }, [primarySeries, minY, spanY]);

  const targetPath = useMemo(() => {
    return secondarySeries
      .map((val, idx) => `${idx === 0 ? 'M' : 'L'} ${xForIdx(idx).toFixed(1)} ${yForVal(val).toFixed(1)}`)
      .join(' ');
  }, [secondarySeries, minY, spanY]);

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => minY + spanY * t);
  const decimals = 'decimals' in activeVarDef ? activeVarDef.decimals : 1;

  // Compute highlight bands in Year (365d) mode (supports Dec→Jan wrapping cleanly)
  const renderDaySpanRects = (
    start1: number,
    end1: number,
    fill: string,
    stroke: string,
    keyPrefix: string,
    dashed = false,
  ) => {
    const rects: Array<{ x1: number; x2: number }> = [];
    if (start1 <= end1) {
      rects.push({ x1: xForIdx(start1 - 1), x2: xForIdx(end1 - 1) });
    } else {
      rects.push({ x1: xForIdx(start1 - 1), x2: padL + plotW });
      rects.push({ x1: padL, x2: xForIdx(end1 - 1) });
    }
    return rects.map((r, i) => (
      <rect
        key={`${keyPrefix}-${i}`}
        x={r.x1}
        y={padT}
        width={Math.max(4, r.x2 - r.x1)}
        height={plotH}
        fill={fill}
        stroke={stroke}
        strokeWidth={1}
        strokeDasharray={dashed ? '3 2' : undefined}
      />
    ));
  };

  const monthTickDays = [1, 32, 60, 91, 121, 152, 182, 213, 244, 274, 305, 335];
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">
            {isYearMode
              ? `Annual 365-Day Terrestrial Cycle & Compatible Season Overlay (${activeVarDef.label})`
              : `${windowMatch.durationDays}-Day Simulation Block Trajectory (${activeVarDef.label})`}
          </h3>
          <p className="text-xs text-slate-500">
            {earthRegion.name} ({windowMatch.earthWindowLabel}) vs. {targetSite.name} (Day{' '}
            {windowMatch.targetStartDay}–{windowMatch.targetEndDay})
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Variable Selector across all active dynamic variables */}
          <select
            aria-label="Dynamic time-series variable"
            value={activeVarDef.key}
            onChange={(e) => {
              setSelectedVarKey(e.target.value);
              setHoverIdx(null);
            }}
            className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 focus:border-violet-600 focus:outline-none"
          >
            {dynamicVariables.map((v) => (
              <option key={v.key} value={v.key}>
                {v.label} {v.unit ? `(${v.unit})` : ''}
              </option>
            ))}
          </select>

          {/* Dual Mode Switch: 365d Year vs D-day Block */}
          <div className="flex items-center gap-0.5 rounded-md border border-slate-200 bg-slate-100 p-0.5">
            <button
              type="button"
              onClick={() => {
                setChartMode('year365');
                setHoverIdx(null);
              }}
              className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                chartMode === 'year365'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Earth Year (365d)
            </button>
            <button
              type="button"
              onClick={() => {
                setChartMode('windowD');
                setHoverIdx(null);
              }}
              className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                chartMode === 'windowD'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Sim Days ({windowMatch.durationDays}d)
            </button>
          </div>
        </div>
      </div>

      {/* Main SVG Plot */}
      <div className="relative rounded border border-slate-200 bg-white p-2">
        <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto">
          {/* Translucent Compatible Seasons + Optimal D-day block in 365d Year mode */}
          {isYearMode && (
            <>
              {compatibleSeasons.map((season) =>
                renderDaySpanRects(
                  season.seasonStartDay,
                  season.seasonEndDay,
                  'rgba(139, 92, 246, 0.11)',
                  'rgba(124, 58, 237, 0.35)',
                  `season-${season.seasonIndex}`,
                  true,
                ),
              )}
              {renderDaySpanRects(
                windowMatch.earthStartDay,
                windowMatch.earthEndDay,
                'rgba(250, 128, 114, 0.22)',
                '#e85d4f',
                'best-block',
                false,
              )}
            </>
          )}

          {/* Horizontal Y gridlines */}
          {yTicks.map((tick, idx) => {
            const y = yForVal(tick);
            return (
              <g key={`yt-${idx}`}>
                <line x1={padL} y1={y} x2={width - padR} y2={y} stroke="#f1f5f9" strokeWidth={1} />
                <text
                  x={padL - 8}
                  y={y + 3}
                  textAnchor="end"
                  className="fill-slate-500 text-[10px] font-mono tabular-nums"
                >
                  {tick.toFixed(decimals > 1 ? 2 : decimals === 1 && spanY < 10 ? 1 : 0)}
                </text>
              </g>
            );
          })}

          {/* X-Axis Labels */}
          {isYearMode
            ? monthTickDays.map((doy, idx) => (
                <g key={`m-${idx}`}>
                  <line
                    x1={xForIdx(doy - 1)}
                    y1={padT}
                    x2={xForIdx(doy - 1)}
                    y2={padT + plotH}
                    stroke="#f8fafc"
                    strokeWidth={1}
                  />
                  <text
                    x={xForIdx(doy - 1) + 4}
                    y={height - 8}
                    className="fill-slate-500 text-[9.5px] font-mono"
                  >
                    {monthNames[idx]}
                  </text>
                </g>
              ))
            : primarySeries.map((_, idx) => {
                if (count > 16 && idx % Math.ceil(count / 8) !== 0 && idx !== count - 1) return null;
                return (
                  <text
                    key={`dx-${idx}`}
                    x={xForIdx(idx)}
                    y={height - 8}
                    textAnchor="middle"
                    className="fill-slate-500 text-[10px] font-mono tabular-nums"
                  >
                    D{idx + 1}
                  </text>
                );
              })}

          {/* Target & Earth curves */}
          <path d={targetPath} fill="none" stroke="#e85d4f" strokeWidth={2} strokeDasharray="5 3" />
          <path d={earthPath} fill="none" stroke="#7c3aed" strokeWidth={2.2} />

          {/* Hover Crosshair */}
          {hoverIdx !== null && (
            <>
              <line
                x1={xForIdx(hoverIdx)}
                y1={padT}
                x2={xForIdx(hoverIdx)}
                y2={padT + plotH}
                stroke="#0f172a"
                strokeOpacity={0.4}
                strokeWidth={1}
                strokeDasharray="2 2"
              />
              <circle
                cx={xForIdx(hoverIdx)}
                cy={yForVal(primarySeries[hoverIdx])}
                r={4.5}
                fill="#7c3aed"
                stroke="#ffffff"
                strokeWidth={1.5}
              />
              <circle
                cx={xForIdx(hoverIdx)}
                cy={yForVal(secondarySeries[hoverIdx])}
                r={4}
                fill="#e85d4f"
                stroke="#ffffff"
                strokeWidth={1.5}
              />
            </>
          )}

          {/* Data markers in short Sim Days mode */}
          {!isYearMode &&
            count <= 45 &&
            primarySeries.map((eVal, idx) => (
              <g key={`pt-${idx}`}>
                <circle cx={xForIdx(idx)} cy={yForVal(eVal)} r={2.6} fill="#7c3aed" />
                <circle cx={xForIdx(idx)} cy={yForVal(secondarySeries[idx])} r={2.3} fill="#e85d4f" />
              </g>
            ))}

          {/* Unified transparent scrub overlay */}
          <rect
            x={padL}
            y={padT}
            width={plotW}
            height={plotH}
            fill="transparent"
            className="cursor-crosshair"
            onMouseMove={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              if (rect.width <= 0) return;
              const relX = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
              const idx = Math.round(relX * (count - 1));
              setHoverIdx(idx);
            }}
            onMouseLeave={() => setHoverIdx(null)}
          />
        </svg>

        {/* Legend & Scrub Readout */}
        <div className="mt-1 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 px-2 pt-2 text-xs font-mono tabular-nums">
          <div className="flex flex-wrap items-center gap-4">
            <span className="inline-flex items-center gap-1.5 text-slate-700">
              <span className="inline-block h-0.5 w-4 bg-violet-600" />
              {earthRegion.name}
            </span>
            <span className="inline-flex items-center gap-1.5 text-slate-700">
              <span className="inline-block h-0.5 w-4 border-t-2 border-dashed border-[#e85d4f]" />
              {targetSite.name} {isYearMode ? '(Window Target)' : ''}
            </span>
            {isYearMode && (
              <>
                <span className="inline-flex items-center gap-1.5 text-violet-700">
                  <span className="inline-block h-2.5 w-3 border border-violet-400 bg-violet-500/15" />
                  Compatible Seasons ({compatibleSeasons.length})
                </span>
                <span className="inline-flex items-center gap-1.5 text-[#c84336]">
                  <span className="inline-block h-2.5 w-3 border border-[#e85d4f] bg-[#fa8072]/25" />
                  Optimal {windowMatch.durationDays}d Block
                </span>
              </>
            )}
          </div>

          {hoverIdx !== null ? (
            <span className="text-slate-900 font-semibold">
              {isYearMode
                ? `${dayOfYearToLabel(hoverIdx + 1)} (D${hoverIdx + 1})`
                : `Sim Day ${hoverIdx + 1}`}
              : Earth {primarySeries[hoverIdx].toFixed(decimals)} {activeVarDef.unit} · Target{' '}
              {secondarySeries[hoverIdx].toFixed(decimals)} {activeVarDef.unit}
            </span>
          ) : (
            <span className="text-slate-400">Scrub chart to inspect daily values</span>
          )}
        </div>
      </div>
    </div>
  );
};
