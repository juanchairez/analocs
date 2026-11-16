import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as d3 from 'd3';
import { feature, mesh } from 'topojson-client';
import type { Topology } from 'topojson-specification';
import countriesAtlas from 'world-atlas/countries-110m.json';
import { EvaluatedEarthRegion } from '../data/analocsDatabase';
import { HEATMAP_LEGEND_GRADIENT, sampleSimilarityRgb } from '../utils/heatmapPalette';

interface EarthGlobalMapProps {
  evaluatedRegions: EvaluatedEarthRegion[];
  selectedEarthId: string;
  onSelectEarth: (regionId: string) => void;
}

type HeatmapLayerMode = 'd3-density' | 'idw-field' | 'pins-only';
type ConcentrationCutoff = 'all-50' | 'high-65' | 'peak-75' | 'meets-only';
type KernelSpread = 'tight' | 'regional' | 'broad';
type FieldMetric = 'weighted' | 'robustness' | 'coverage';

interface ProjectedRegion {
  item: EvaluatedEarthRegion;
  x: number;
  y: number;
  score: number;
  densityWeight: number;
}

const MAP_W = 720;
const MAP_H = 540;
const GRID_W = 180;
const GRID_H = 135;

// Exact Web Mercator projection framed for [-78.5°S .. +81.8°N]
const MERCATOR_PROJECTION = d3
  .geoMercator()
  .scale(MAP_W / (2 * Math.PI))
  .translate([MAP_W / 2, 286])
  .clipExtent([
    [0, 0],
    [MAP_W, MAP_H],
  ]);

const topology = countriesAtlas as unknown as Topology;
const LAND_GEO = feature(
  topology,
  topology.objects.land as Parameters<typeof feature>[1],
);
const BORDERS_GEO = mesh(
  topology,
  topology.objects.countries as Parameters<typeof mesh>[1],
  (a, b) => a !== b,
);
const GRATICULE_GEO = d3.geoGraticule().step([30, 30])();
const EQUATOR_GEO = d3
  .geoGraticule()
  .step([360, 180])
  .extent([
    [-180, -0.01],
    [180, 0.01],
  ])();

const geoPathMercator = d3.geoPath(MERCATOR_PROJECTION);
const pixelGeoPath = d3.geoPath();
const LAND_SVG_PATH = geoPathMercator(LAND_GEO) ?? '';
const BORDERS_SVG_PATH = geoPathMercator(BORDERS_GEO) ?? '';
const GRATICULE_SVG_PATH = geoPathMercator(GRATICULE_GEO) ?? '';
const EQUATOR_SVG_PATH = geoPathMercator(EQUATOR_GEO) ?? '';

// Calibrated D3 Salmon-to-Lilac perceptual interpolator
const D3_LILAC_SALMON_INTERPOLATOR = d3.interpolateRgbBasis([
  '#FA8072', // Salmon (low concentration / low similarity)
  '#E6A4B4', // Rose-Mauve transition
  '#C4B5FD', // Soft Lilac
  '#8B5CF6', // Lilac
  '#5B21B6', // Deep Violet-Lilac (peak concentration)
]);

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = Math.PI / 180;
  const dLat = (lat2 - lat1) * toRad;
  const dLon = (lon2 - lon1) * toRad;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * toRad) * Math.cos(lat2 * toRad) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function getMetricValue(item: EvaluatedEarthRegion, metric: FieldMetric): number {
  if (metric === 'robustness') return item.bestWindow.minVariableSimilarityPct;
  if (metric === 'coverage') return item.bestWindow.toleranceCoveragePct;
  return item.bestWindow.weightedSimilarityPct;
}

function interpolateFieldAt(
  lat: number,
  lon: number,
  regions: EvaluatedEarthRegion[],
  metric: FieldMetric,
): { value: number; density: number; nearest: EvaluatedEarthRegion | null; nearestKm: number } {
  if (regions.length === 0) {
    return { value: 0, density: 0, nearest: null, nearestKm: Infinity };
  }

  let sumW = 0;
  let sumWV = 0;
  let maxGauss = 0;
  let nearest: EvaluatedEarthRegion | null = null;
  let nearestKm = Infinity;

  const sigmaSq = 2 * 18 * 18;
  const densitySigmaSq = 2 * 24 * 24;

  for (let i = 0; i < regions.length; i++) {
    const item = regions[i];
    const r = item.region;
    let dLon = Math.abs(lon - r.lon);
    if (dLon > 180) dLon = 360 - dLon;
    const avgLatRad = (((lat + r.lat) * 0.5) * Math.PI) / 180;
    const dx = dLon * Math.max(0.25, Math.cos(avgLatRad));
    const dy = lat - r.lat;
    const d2 = dx * dx + dy * dy;

    const g = Math.exp(-d2 / sigmaSq);
    const w = g / (d2 + 10);
    const val = getMetricValue(item, metric);

    sumW += w;
    sumWV += w * val;

    const dg = Math.exp(-d2 / densitySigmaSq);
    if (dg > maxGauss) maxGauss = dg;

    if (d2 < 3600 || nearest === null) {
      const km = haversineKm(lat, lon, r.lat, r.lon);
      if (km < nearestKm) {
        nearestKm = km;
        nearest = item;
      }
    }
  }

  return {
    value: sumW > 1e-12 ? sumWV / sumW : 0,
    density: maxGauss,
    nearest,
    nearestKm,
  };
}

export const EarthGlobalMap: React.FC<EarthGlobalMapProps> = ({
  evaluatedRegions,
  selectedEarthId,
  onSelectEarth,
}) => {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [zoom, setZoom] = useState<number>(1);
  const [layerMode, setLayerMode] = useState<HeatmapLayerMode>('d3-density');
  const [cutoffMode, setCutoffMode] = useState<ConcentrationCutoff>('high-65');
  const [kernelSpread, setKernelSpread] = useState<KernelSpread>('regional');
  const [idwMetric, setIdwMetric] = useState<FieldMetric>('weighted');
  const [showPins, setShowPins] = useState<boolean>(true);
  const [hoveredContourPct, setHoveredContourPct] = useState<number | null>(null);
  const [probe, setProbe] = useState<{
    lat: number;
    lon: number;
    interpolated: number;
    density: number;
    nearest: EvaluatedEarthRegion | null;
    nearestKm: number;
  } | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const offscreenRef = useRef<HTMLCanvasElement | null>(null);

  const activeHovered = useMemo(
    () => evaluatedRegions.find((r) => r.region.id === hoveredId) ?? null,
    [evaluatedRegions, hoveredId],
  );

  // Top active variable weights for contextual subtitle
  const topWeightLabel = useMemo(() => {
    const first = evaluatedRegions[0];
    if (!first) return '';
    return [...first.bestWindow.variableEvaluations]
      .filter((v) => v.enabled)
      .sort((a, b) => b.weightNormalized - a.weightNormalized)
      .slice(0, 3)
      .map((v) => `${v.shortLabel} ${Math.round(v.weightNormalized * 100)}%`)
      .join(' · ');
  }, [evaluatedRegions]);

  const cutoffValue =
    cutoffMode === 'all-50' ? 50 : cutoffMode === 'peak-75' ? 75 : 65;

  const { projectedRegions, qualifiedCount, isRelativeFallback } = useMemo(() => {
    if (evaluatedRegions.length === 0) {
      return { projectedRegions: [] as ProjectedRegion[], qualifiedCount: 0, isRelativeFallback: false };
    }

    const rawScores = evaluatedRegions.map((item) => item.bestWindow.weightedSimilarityPct);
    const maxScore = d3.max(rawScores) ?? 100;
    const minScore = d3.min(rawScores) ?? 0;

    let qualified = 0;
    for (const item of evaluatedRegions) {
      if (cutoffMode === 'meets-only') {
        if (item.status === 'meets') qualified++;
      } else if (item.bestWindow.weightedSimilarityPct >= cutoffValue) {
        qualified++;
      }
    }

    // If strict cutoff yields zero sites, smoothly fall back to relative upper quartile so KDE still guides user
    const fallback = qualified === 0;
    const effectiveFloor = fallback
      ? minScore + (maxScore - minScore) * 0.45
      : cutoffValue;

    const projected: ProjectedRegion[] = evaluatedRegions.map((item) => {
      const coords = MERCATOR_PROJECTION([item.region.lon, item.region.lat]) ?? [
        MAP_W / 2,
        MAP_H / 2,
      ];
      const score = item.bestWindow.weightedSimilarityPct;

      let weight = 0;
      if (cutoffMode === 'meets-only' && !fallback) {
        if (item.status === 'meets') {
          weight = 0.65 + 0.55 * Math.max(0, (score - 50) / 50);
        }
      } else if (score >= effectiveFloor) {
        const span = Math.max(5, 100 - effectiveFloor);
        const normalized = Math.min(1, (score - effectiveFloor) / span);
        const passBoost = item.status === 'meets' ? 1.28 : 0.92;
        weight = (0.28 + 0.72 * Math.pow(normalized, 1.35)) * passBoost;
      } else {
        // Minimal baseline trace so low-similarity sites remain lightly visible if isolated
        weight = 0.04;
      }

      return {
        item,
        x: coords[0],
        y: coords[1],
        score,
        densityWeight: weight,
      };
    });

    return {
      projectedRegions: projected,
      qualifiedCount: qualified,
      isRelativeFallback: fallback,
    };
  }, [evaluatedRegions, cutoffMode, cutoffValue]);

  // Compute D3 Kernel Density Estimation (KDE) contours weighted by similarity
  const d3Contours = useMemo(() => {
    if (layerMode !== 'd3-density' || projectedRegions.length === 0) {
      return { paths: [] as { d: string; value: number; norm: number; color: string }[], maxVal: 0 };
    }

    const bandwidth =
      kernelSpread === 'tight' ? 20 : kernelSpread === 'broad' ? 42 : 30;

    const kde = d3
      .contourDensity<ProjectedRegion>()
      .x((d) => d.x)
      .y((d) => d.y)
      .weight((d) => d.densityWeight)
      .size([MAP_W, MAP_H])
      .bandwidth(bandwidth)
      .thresholds(14);

    const rawContours = kde(projectedRegions);
    const maxVal = d3.max(rawContours, (c) => c.value) ?? 1e-6;
    const colorScale = d3.scaleSequential(D3_LILAC_SALMON_INTERPOLATOR).domain([0, maxVal]);

    const paths = rawContours
      .map((c) => ({
        d: pixelGeoPath(c) ?? '',
        value: c.value,
        norm: maxVal > 0 ? c.value / maxVal : 0,
        color: colorScale(c.value),
      }))
      .filter((p) => p.d.length > 0);

    return { paths, maxVal };
  }, [layerMode, projectedRegions, kernelSpread]);

  // Render Canvas IDW Spatial Field only when 'idw-field' layer is selected
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, MAP_W, MAP_H);
    if (layerMode !== 'idw-field' || evaluatedRegions.length === 0) return;

    const gw = evaluatedRegions.length > 200 ? 110 : GRID_W;
    const gh = evaluatedRegions.length > 200 ? 82 : GRID_H;
    const sampleRegions =
      evaluatedRegions.length > 250 ? evaluatedRegions.slice(0, 250) : evaluatedRegions;

    if (!offscreenRef.current) {
      offscreenRef.current = document.createElement('canvas');
    }
    const offscreen = offscreenRef.current;
    offscreen.width = gw;
    offscreen.height = gh;
    const octx = offscreen.getContext('2d');
    if (!octx) return;

    const imgData = octx.createImageData(gw, gh);
    const data = imgData.data;

    for (let gy = 0; gy < gh; gy++) {
      const py = ((gy + 0.5) / gh) * MAP_H;
      for (let gx = 0; gx < gw; gx++) {
        const px = ((gx + 0.5) / gw) * MAP_W;
        const lonLat = MERCATOR_PROJECTION.invert?.([px, py]);
        if (!lonLat) continue;
        const [lon, lat] = lonLat;
        const { value, density } = interpolateFieldAt(lat, lon, sampleRegions, idwMetric);
        const [r, g, b] = sampleSimilarityRgb(value);
        const alpha = Math.round(234 * Math.pow(density, 0.65));

        const idx = (gy * gw + gx) * 4;
        data[idx] = r;
        data[idx + 1] = g;
        data[idx + 2] = b;
        data[idx + 3] = alpha;
      }
    }
    octx.putImageData(imgData, 0, 0);

    ctx.save();
    ctx.beginPath();
    d3.geoPath(MERCATOR_PROJECTION, ctx)(LAND_GEO);
    ctx.clip();

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, MAP_W, MAP_H);

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(offscreen, 0, 0, MAP_W, MAP_H);
    ctx.restore();
  }, [evaluatedRegions, layerMode, idwMetric]);

  const handleSvgMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const svgX = ((e.clientX - rect.left) / rect.width) * MAP_W;
    const svgY = ((e.clientY - rect.top) / rect.height) * MAP_H;
    const lonLat = MERCATOR_PROJECTION.invert?.([svgX, svgY]);
    if (!lonLat) return;
    const [lon, lat] = lonLat;
    const field = interpolateFieldAt(lat, lon, evaluatedRegions, idwMetric);
    setProbe({
      lat,
      lon,
      interpolated: field.value,
      density: field.density,
      nearest: field.nearest,
      nearestKm: field.nearestKm,
    });
  };

  const handleMapBackgroundClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (hoveredId) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const svgX = ((e.clientX - rect.left) / rect.width) * MAP_W;
    const svgY = ((e.clientY - rect.top) / rect.height) * MAP_H;
    const lonLat = MERCATOR_PROJECTION.invert?.([svgX, svgY]);
    if (!lonLat) return;
    const [lon, lat] = lonLat;
    const field = interpolateFieldAt(lat, lon, evaluatedRegions, idwMetric);
    if (field.nearest && field.nearestKm <= 1400) {
      onSelectEarth(field.nearest.region.id);
    }
  };

  const metricLabel =
    idwMetric === 'robustness'
      ? 'Min Variable Robustness'
      : idwMetric === 'coverage'
        ? '365d Dynamic Window Fit'
        : 'Weighted Similarity';

  const pinsVisible = layerMode === 'pins-only' || showPins;
  const denseDataset = projectedRegions.length > 150;

  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">
            Global Mercator Analog Concentration Heatmap (D3 KDE)
          </h3>
          <p className="text-xs text-slate-500">
            {layerMode === 'd3-density' ? (
              <>
                {isRelativeFallback
                  ? `0 sites meet strict cutoff — showing relative peak density`
                  : `${qualifiedCount} of ${evaluatedRegions.length} regions driving hotspot concentration`}
                {topWeightLabel ? ` · Top weights: ${topWeightLabel}` : ''}
              </>
            ) : (
              `Conformal Web Mercator projection · ${evaluatedRegions.length} terrestrial region(s)`
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          {/* Heatmap Layer Switch */}
          <div className="flex items-center rounded border border-slate-200 bg-slate-100 p-0.5">
            {(
              [
                { id: 'd3-density', label: 'D3 Concentration' },
                { id: 'idw-field', label: 'IDW Field' },
                { id: 'pins-only', label: 'Pins Only' },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setLayerMode(m.id)}
                className={`rounded px-2 py-0.5 text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  layerMode === m.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          {/* D3 Density Concentration Controls */}
          {layerMode === 'd3-density' && (
            <>
              <select
                aria-label="Concentration similarity cutoff"
                value={cutoffMode}
                onChange={(e) => setCutoffMode(e.target.value as ConcentrationCutoff)}
                className="rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 focus:border-violet-600 focus:outline-none"
              >
                <option value="all-50">Cutoff: ≥50% Similarity</option>
                <option value="high-65">Cutoff: ≥65% High Match</option>
                <option value="peak-75">Cutoff: ≥75% Peak Match</option>
                <option value="meets-only">Cutoff: Passing Thresholds Only</option>
              </select>

              <select
                aria-label="Kernel density radius"
                value={kernelSpread}
                onChange={(e) => setKernelSpread(e.target.value as KernelSpread)}
                className="rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 focus:border-violet-600 focus:outline-none"
              >
                <option value="tight">Radius: Tight</option>
                <option value="regional">Radius: Regional</option>
                <option value="broad">Radius: Broad</option>
              </select>
            </>
          )}

          {/* IDW Field Metric Selector */}
          {layerMode === 'idw-field' && (
            <select
              aria-label="IDW heatmap metric"
              value={idwMetric}
              onChange={(e) => setIdwMetric(e.target.value as FieldMetric)}
              className="rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 focus:border-violet-600 focus:outline-none"
            >
              <option value="weighted">Field: Weighted Similarity</option>
              <option value="robustness">Field: Min Var Robustness</option>
              <option value="coverage">Field: Dynamic Window Fit</option>
            </select>
          )}

          {/* Toggle Station Pins Overlay */}
          {layerMode !== 'pins-only' && (
            <button
              type="button"
              onClick={() => setShowPins((v) => !v)}
              className={`rounded border px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                showPins
                  ? 'border-violet-300 bg-violet-50 text-violet-800'
                  : 'border-slate-200 bg-white text-slate-600 hover:text-slate-900'
              }`}
            >
              {showPins ? 'Pins: On' : 'Pins: Off'}
            </button>
          )}

          {/* Zoom Controls */}
          <div className="flex items-center rounded border border-slate-200 bg-white font-mono">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(1, Math.round((z - 0.25) * 100) / 100))}
              className="px-2 py-0.5 text-slate-700 hover:bg-slate-100 cursor-pointer"
              aria-label="Zoom out map"
            >
              −
            </button>
            <span className="border-x border-slate-200 px-2 py-0.5 text-[11px] text-slate-600 tabular-nums">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(2, Math.round((z + 0.25) * 100) / 100))}
              className="px-2 py-0.5 text-slate-700 hover:bg-slate-100 cursor-pointer"
              aria-label="Zoom in map"
            >
              +
            </button>
          </div>
        </div>
      </div>

      {/* Mercator Map Viewport */}
      <div className="relative overflow-hidden rounded border border-slate-200 bg-[#EEF2F7]">
        <div
          className="relative transition-transform duration-200 ease-out origin-center"
          style={{ transform: `scale(${zoom})` }}
        >
          {/* Canvas Layer for IDW Spatial Field mode */}
          <canvas
            ref={canvasRef}
            width={MAP_W}
            height={MAP_H}
            className="pointer-events-none absolute inset-0 h-full w-full block"
          />

          <svg
            viewBox={`0 0 ${MAP_W} ${MAP_H}`}
            className="relative z-10 w-full h-auto block cursor-crosshair"
            onMouseMove={handleSvgMouseMove}
            onMouseLeave={() => {
              setProbe(null);
              setHoveredContourPct(null);
            }}
            onClick={handleMapBackgroundClick}
          >
            <defs>
              <clipPath id="mercator-land-clip">
                <path d={LAND_SVG_PATH} />
              </clipPath>
            </defs>

            {/* Mercator 30° Graticule & Equator */}
            <path d={GRATICULE_SVG_PATH} fill="none" stroke="#dbe3ee" strokeWidth={0.65} />
            <path d={EQUATOR_SVG_PATH} fill="none" stroke="#cbd5e1" strokeWidth={0.95} />

            {/* White Continental Landmass Base */}
            <path
              d={LAND_SVG_PATH}
              fill={layerMode === 'idw-field' ? 'transparent' : '#ffffff'}
            />

            {/* D3 Kernel Density Heatmap Contours (Land-Clipped + Soft Coastal Halo) */}
            {layerMode === 'd3-density' && d3Contours.paths.length > 0 && (
              <>
                {/* Subtle coastal/archipelago isoline glow so island hotspots remain visible */}
                <g opacity={0.22}>
                  {d3Contours.paths.map((contour, idx) => (
                    <path
                      key={`halo-${idx}`}
                      d={contour.d}
                      fill={contour.color}
                      fillOpacity={0.24 + contour.norm * 0.45}
                    />
                  ))}
                </g>

                {/* Crisp D3 KDE Contour Bands clipped strictly inside Natural Earth continents */}
                <g clipPath="url(#mercator-land-clip)">
                  {d3Contours.paths.map((contour, idx) => (
                    <path
                      key={`kde-${idx}`}
                      d={contour.d}
                      fill={contour.color}
                      fillOpacity={0.24 + contour.norm * 0.64}
                      stroke={contour.color}
                      strokeOpacity={0.55}
                      strokeWidth={0.65}
                      onMouseEnter={() => setHoveredContourPct(Math.round(contour.norm * 100))}
                      onMouseLeave={() => setHoveredContourPct(null)}
                    />
                  ))}
                </g>
              </>
            )}

            {/* Continental Coastlines & Country Borders */}
            <path
              d={LAND_SVG_PATH}
              fill="none"
              stroke={layerMode === 'pins-only' ? '#94a3b8' : '#64748b'}
              strokeOpacity={layerMode === 'pins-only' ? 0.9 : 0.72}
              strokeWidth={0.85}
            />
            <path
              d={BORDERS_SVG_PATH}
              fill="none"
              stroke={layerMode === 'pins-only' ? '#cbd5e1' : '#94a3b8'}
              strokeOpacity={layerMode === 'pins-only' ? 0.8 : 0.4}
              strokeWidth={0.45}
            />

            {/* Candidate Earth Region Markers (non-selected first so selected renders on top) */}
            {pinsVisible &&
              projectedRegions
                .filter(({ item }) => item.region.id !== selectedEarthId)
                .map(({ item, x, y }) => {
                  const isHovered = item.region.id === hoveredId;
                  const meets = item.status === 'meets';

                  return (
                    <g
                      key={item.region.id}
                      transform={`translate(${x}, ${y})`}
                      className="cursor-pointer"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectEarth(item.region.id);
                      }}
                      onMouseEnter={() => setHoveredId(item.region.id)}
                      onMouseLeave={() => setHoveredId(null)}
                    >
                      {meets ? (
                        <circle
                          r={isHovered ? 5.6 : denseDataset ? 2.8 : 4.2}
                          fill="#7c3aed"
                          stroke="#ffffff"
                          strokeWidth={denseDataset ? 0.9 : 1.4}
                        />
                      ) : (
                        <polygon
                          points="0,-5.4 5.0,3.8 -5.0,3.8"
                          transform={
                            isHovered ? 'scale(1.22)' : denseDataset ? 'scale(0.65)' : 'scale(0.95)'
                          }
                          fill="#e85d4f"
                          stroke="#ffffff"
                          strokeWidth={denseDataset ? 0.8 : 1.2}
                        />
                      )}
                    </g>
                  );
                })}

            {/* High-Contrast Selected Region Reticle & Marker (Always visible on top of heatmap & pins) */}
            {projectedRegions
              .filter(({ item }) => item.region.id === selectedEarthId)
              .map(({ item, x, y }) => {
                const meets = item.status === 'meets';
                const placeLeft = x > MAP_W - 165;
                const placeBelow = y < 44;
                const labelText = `${item.region.name} · ${item.bestWindow.weightedSimilarityPct.toFixed(0)}%`;
                const boxW = Math.min(185, Math.max(84, labelText.length * 6.2 + 16));
                const boxX = placeLeft ? -boxW - 14 : 14;
                const boxY = placeBelow ? 10 : -24;

                return (
                  <g
                    key={`sel-${item.region.id}`}
                    transform={`translate(${x}, ${y})`}
                    className="cursor-pointer"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectEarth(item.region.id);
                    }}
                    onMouseEnter={() => setHoveredId(item.region.id)}
                    onMouseLeave={() => setHoveredId(null)}
                  >
                    {/* High-contrast white outer halo + dark slate ring so reticle pops over deep violet or white */}
                    <circle
                      r={13}
                      fill="none"
                      stroke="#ffffff"
                      strokeWidth={3.6}
                      strokeOpacity={0.96}
                    />
                    <circle
                      r={13}
                      fill="none"
                      stroke="#0f172a"
                      strokeWidth={1.8}
                      strokeDasharray="3.5 2"
                    />

                    {/* Crisp 4-way white-cased crosshair ticks */}
                    <g stroke="#ffffff" strokeWidth={2.8} strokeLinecap="round">
                      <line x1={0} y1={-17.5} x2={0} y2={-9.5} />
                      <line x1={0} y1={9.5} x2={0} y2={17.5} />
                      <line x1={-17.5} y1={0} x2={-9.5} y2={0} />
                      <line x1={9.5} y1={0} x2={17.5} y2={0} />
                    </g>
                    <g stroke="#0f172a" strokeWidth={1.3} strokeLinecap="round">
                      <line x1={0} y1={-17.5} x2={0} y2={-9.5} />
                      <line x1={0} y1={9.5} x2={0} y2={17.5} />
                      <line x1={-17.5} y1={0} x2={-9.5} y2={0} />
                      <line x1={9.5} y1={0} x2={17.5} y2={0} />
                    </g>

                    {/* Double-ringed high-contrast central pin */}
                    {meets ? (
                      <>
                        <circle r={7.2} fill="#0f172a" stroke="#ffffff" strokeWidth={2.2} />
                        <circle r={4.2} fill="#c4b5fd" />
                      </>
                    ) : (
                      <>
                        <polygon
                          points="0,-8.5 7.8,5.8 -7.8,5.8"
                          fill="#0f172a"
                          stroke="#ffffff"
                          strokeWidth={2.0}
                        />
                        <polygon points="0,-4.8 4.4,3.4 -4.4,3.4" fill="#fa8072" />
                      </>
                    )}

                    {/* High-contrast station tag */}
                    <g className="pointer-events-none">
                      <rect
                        x={boxX}
                        y={boxY}
                        width={boxW}
                        height={18}
                        rx={3}
                        fill="#0f172a"
                        fillOpacity={0.92}
                        stroke="#ffffff"
                        strokeWidth={1.2}
                      />
                      <text
                        x={boxX + boxW / 2}
                        y={boxY + 12}
                        textAnchor="middle"
                        className="fill-white font-mono text-[9.5px] font-semibold"
                      >
                        {labelText}
                      </text>
                    </g>
                  </g>
                );
              })}
          </svg>
        </div>
      </div>

      {/* Calibrated D3 Color Scale & Marker Legend */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-0.5 text-[11px] font-mono tabular-nums text-slate-600">
        {layerMode === 'd3-density' ? (
          <div className="flex items-center gap-2">
            <span className="text-slate-500">High-Similarity Concentration:</span>
            <span>Low</span>
            <div
              className="h-2.5 w-36 rounded-sm border border-slate-300"
              style={{
                background:
                  'linear-gradient(90deg, rgba(250,128,114,0.45) 0%, #E6A4B4 30%, #C4B5FD 55%, #8B5CF6 80%, #5B21B6 100%)',
              }}
              aria-hidden="true"
            />
            <span>Peak</span>
          </div>
        ) : layerMode === 'idw-field' ? (
          <div className="flex items-center gap-2">
            <span className="text-slate-500">{metricLabel}:</span>
            <span>0%</span>
            <div
              className="h-2.5 w-36 rounded-sm border border-slate-300"
              style={{ background: HEATMAP_LEGEND_GRADIENT }}
              aria-hidden="true"
            />
            <span>100%</span>
          </div>
        ) : (
          <span className="text-slate-500">Station markers only</span>
        )}

        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1 text-violet-700 font-medium">
            <span>●</span> Meets Thresholds
          </span>
          <span className="inline-flex items-center gap-1 text-[#c84336] font-medium">
            <span>▲</span> Below Threshold
          </span>
        </div>
      </div>

      {/* Hover / Spatial Crosshair Readout */}
      <div className="min-h-[34px] rounded border border-slate-200 bg-white px-3 py-1.5 text-xs font-mono tabular-nums flex flex-wrap items-center justify-between gap-2">
        {activeHovered ? (
          <>
            <span className="font-semibold text-slate-900">
              {activeHovered.region.name} ({activeHovered.region.country})
            </span>
            <span className="text-slate-600">
              {activeHovered.region.coordinatesLabel} · Best Window:{' '}
              {activeHovered.bestWindow.earthWindowLabel}
            </span>
            <span
              className={
                activeHovered.status === 'meets'
                  ? 'text-violet-700 font-semibold'
                  : 'text-[#c84336] font-semibold'
              }
            >
              {activeHovered.status === 'meets' ? '● Meets Thresholds' : '▲ Below Threshold'} ·{' '}
              {activeHovered.bestWindow.weightedSimilarityPct.toFixed(1)}%
            </span>
          </>
        ) : probe ? (
          <>
            <span className="text-slate-700">
              Probe: {Math.abs(probe.lat).toFixed(1)}° {probe.lat >= 0 ? 'N' : 'S'},{' '}
              {Math.abs(probe.lon).toFixed(1)}° {probe.lon >= 0 ? 'E' : 'W'}
            </span>
            <span className="text-slate-600">
              {layerMode === 'd3-density' && hoveredContourPct !== null
                ? `D3 KDE Band: ${hoveredContourPct}% peak concentration`
                : probe.density >= 0.12
                  ? `Local ${metricLabel}: ${probe.interpolated.toFixed(1)}%`
                  : 'Low station density (open ocean / remote interior)'}
            </span>
            {probe.nearest && (
              <span className="text-violet-700 font-medium">
                Nearest: {probe.nearest.region.name} ({Math.round(probe.nearestKm)} km ·{' '}
                {probe.nearest.bestWindow.weightedSimilarityPct.toFixed(1)}%)
              </span>
            )}
          </>
        ) : (
          <span className="text-slate-500">
            Adjust variable weightings on the left to reshape D3 analog concentration hotspots, or click any site to inspect.
          </span>
        )}
      </div>
    </div>
  );
};
