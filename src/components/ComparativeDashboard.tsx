import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  Database,
  Download,
  ExternalLink,
  Filter,
  Globe,
  Layers,
  Play,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Upload,
} from 'lucide-react';
import {
  CelestialBodyId,
  EarthAnalogRegion,
  EvaluatedEarthRegion,
  MISSION_PRESETS,
  PLANETARY_OVERVIEWS,
  PlanetarySite,
  VariableCategory,
  VariableControlsMap,
  VariableDefinition,
  VariableKey,
  dayOfYearToLabel,
  evaluateAllEarthRegions,
  getPlanetaryTimeInfo,
} from '../data/analocsDatabase';
import { DatabaseConnectionStatus } from '../services/terraAnalogConnector';
import { PlanetaryViewport } from '../three/PlanetaryViewport';
import { DiurnalCycleChart } from './DiurnalCycleChart';
import { EarthGlobalMap } from './EarthGlobalMap';
import { GlobalAnalyticsPanel } from './GlobalAnalyticsPanel';
import { RadarComparisonChart } from './RadarComparisonChart';

interface ComparativeDashboardProps {
  body: CelestialBodyId;
  planetarySites: PlanetarySite[];
  earthRegions: EarthAnalogRegion[];
  activeVariables: VariableDefinition[];
  selectedSiteId: string;
  onSelectSite: (siteId: string) => void;
  onSwitchBody: (body: CelestialBodyId) => void;
  onBackTo3DExplorer: () => void;
  controls: VariableControlsMap;
  onChangeControls: (next: VariableControlsMap) => void;
  onResetControls: () => void;
  onRegisterCustomVariable: (def: VariableDefinition) => void;
  arrivalDate: string;
  onChangeArrivalDate: (date: string) => void;
  targetStartDay: number;
  onChangeTargetStartDay: (day: number) => void;
  durationDays: number;
  onChangeDurationDays: (days: number) => void;
  windowTolerancePct: number;
  onChangeWindowTolerancePct: (pct: number) => void;
  datasetSha256: string;
  dbStatus: DatabaseConnectionStatus;
  onOpenImporter: () => void;
  onOpenFormulaDbModal: (selectedEarth: EvaluatedEarthRegion | null) => void;
  onExportBrief: (evaluated: EvaluatedEarthRegion[], selectedEarth: EvaluatedEarthRegion) => void;
}

const BASIC_GROUPS: Array<{
  id: VariableCategory;
  label: string;
  subtitle: string;
}> = [
  {
    id: 'topography',
    label: 'Topography & Surface',
    subtitle: 'Slope inclination, azimuth aspect, and RMS surface roughness.',
  },
  {
    id: 'dynamic',
    label: 'Climate, Energy & Dynamics',
    subtitle: '365d cyclic solar flux, min temp, albedo/dust, thermal inertia & H₂O.',
  },
  {
    id: 'geology',
    label: 'Geology & Composition',
    subtitle: 'Oxides (SiO₂, FeO, TiO₂, Al₂O₃) and clay/sulfate/carbonate mineralogy.',
  },
];

function formatEarthAnalogHeading(region: EarthAnalogRegion): string {
  const name = region.name.trim();
  const locationParts = [region.subRegion.trim(), region.country.trim()];
  const location = locationParts
    .filter(
      (part, index) =>
        part.length > 0 &&
        locationParts.findIndex((value) => value.toLowerCase() === part.toLowerCase()) === index,
    )
    .join(', ');
  const includeLocation = location.length > 0 && name.toLowerCase() !== location.toLowerCase();

  return `${name}${includeLocation ? ` — ${location}` : ''} • ${region.continent}`;
}

export const ComparativeDashboard: React.FC<ComparativeDashboardProps> = ({
  body,
  planetarySites,
  earthRegions,
  activeVariables,
  selectedSiteId,
  onSelectSite,
  onSwitchBody,
  onBackTo3DExplorer,
  controls,
  onChangeControls,
  onResetControls,
  onRegisterCustomVariable,
  arrivalDate,
  onChangeArrivalDate,
  targetStartDay,
  onChangeTargetStartDay,
  durationDays,
  onChangeDurationDays,
  windowTolerancePct,
  onChangeWindowTolerancePct,
  datasetSha256,
  dbStatus,
  onOpenImporter,
  onOpenFormulaDbModal,
  onExportBrief,
}) => {
  const [searchMode, setSearchMode] = useState<'advanced' | 'basic'>('advanced');
  const [varCategoryFilter, setVarCategoryFilter] = useState<'all' | VariableCategory>('all');
  const [continentFilter, setContinentFilter] = useState<string>('All');
  const [geoCategoryFilter, setGeoCategoryFilter] = useState<string>('All');
  const [detailTab, setDetailTab] = useState<'variables' | 'timeseries' | 'table' | 'traceability'>(
    'variables',
  );
  const [selectedEarthId, setSelectedEarthId] = useState<string | null>(null);
  const [searchedBody, setSearchedBody] = useState<CelestialBodyId | null>(null);
  const [recalcTick, setRecalcTick] = useState<number>(0);

  // Runtime +Variable form state
  const [showAddVarForm, setShowAddVarForm] = useState<boolean>(false);
  const [newVarKey, setNewVarKey] = useState<string>('');
  const [newVarLabel, setNewVarLabel] = useState<string>('');
  const [newVarUnit, setNewVarUnit] = useState<string>('');
  const [newVarRange, setNewVarRange] = useState<string>('10');
  const [newVarCategory, setNewVarCategory] = useState<VariableCategory>('geology');

  const bodyInfo = PLANETARY_OVERVIEWS[body];
  const bodySites = useMemo(
    () => planetarySites.filter((s) => s.body === body),
    [planetarySites, body],
  );
  const activeSite = bodySites.find((s) => s.id === selectedSiteId) ?? bodySites[0];
  const hasSearched = searchedBody === body;

  useEffect(() => {
    setSearchedBody(null);
    setSelectedEarthId(null);
  }, [body]);

  // Planetary calendar readout synced to Moon (30d) or Mars (687d Sol & Ls°)
  const timeInfo = useMemo(
    () => getPlanetaryTimeInfo(arrivalDate, body, targetStartDay),
    [arrivalDate, body, targetStartDay],
  );

  // Filter terrestrial regions by continent & geological category (including Direct Target Analogs)
  const filteredEarthRegions = useMemo(() => {
    return earthRegions.filter((r) => {
      if (continentFilter !== 'All' && r.continent !== continentFilter) return false;
      if (geoCategoryFilter === 'DIRECT') {
        if (!activeSite) return false;
        const isDirect = Boolean(
          r.directAnalogTargetIds?.some(
            (code) =>
              code === activeSite.id ||
              activeSite.id.startsWith(code) ||
              code.startsWith(activeSite.id),
          ),
        );
        if (!isDirect) return false;
      } else if (geoCategoryFilter !== 'All' && r.geologicalCategory !== geoCategoryFilter) {
        return false;
      }
      return true;
    });
  }, [earthRegions, continentFilter, geoCategoryFilter, activeSite]);

  // Defer the full 365-day scan until the user runs a search.
  const evaluatedRegions = useMemo(() => {
    if (!activeSite || !hasSearched) return [];
    void recalcTick;
    return evaluateAllEarthRegions(activeSite, filteredEarthRegions, {
      targetStartDay,
      durationDays,
      windowTolerancePct,
      controls,
      activeVariables,
    });
  }, [
    activeSite,
    hasSearched,
    filteredEarthRegions,
    targetStartDay,
    durationDays,
    windowTolerancePct,
    controls,
    activeVariables,
    recalcTick,
  ]);

  const compatibleCount = useMemo(
    () => evaluatedRegions.filter((r) => r.status === 'meets').length,
    [evaluatedRegions],
  );

  const activeEvaluatedEarth =
    evaluatedRegions.find((r) => r.region.id === selectedEarthId) ?? evaluatedRegions[0] ?? null;

  const getControl = (v: VariableDefinition) =>
    controls[v.key] ?? {
      enabled: v.defaultEnabled !== false,
      weight: v.defaultWeight,
      minThreshold: v.defaultMinThreshold,
    };

  const enabledVariables = useMemo(
    () => activeVariables.filter((v) => getControl(v).enabled),
    [activeVariables, controls],
  );

  const totalRawWeight = useMemo(
    () =>
      activeVariables.reduce((sum, v) => {
        const c = getControl(v);
        return sum + (c.enabled ? c.weight : 0);
      }, 0),
    [activeVariables, controls],
  );

  const visibleVariables = useMemo(() => {
    if (varCategoryFilter === 'all') return activeVariables;
    return activeVariables.filter((v) => v.category === varCategoryFilter);
  }, [activeVariables, varCategoryFilter]);

  const dynamicVariables = useMemo(() => {
    const dyn = activeVariables.filter((v) => v.isDynamic);
    return dyn.length > 0 ? dyn : activeVariables.slice(0, 2);
  }, [activeVariables]);

  const handleToggleVariable = (v: VariableDefinition, enabled: boolean) => {
    const cur = getControl(v);
    onChangeControls({
      ...controls,
      [v.key]: { ...cur, enabled },
    });
  };

  const handleWeightChange = (v: VariableDefinition, newWeight: number) => {
    const cur = getControl(v);
    onChangeControls({
      ...controls,
      [v.key]: { ...cur, weight: newWeight },
    });
  };

  const handleThresholdChange = (v: VariableDefinition, newThreshold: number) => {
    const cur = getControl(v);
    onChangeControls({
      ...controls,
      [v.key]: { ...cur, minThreshold: newThreshold },
    });
  };

  const handleQuickEnablePreset = (presetMode: 'all' | VariableCategory) => {
    const next = { ...controls };
    for (const v of activeVariables) {
      const cur = getControl(v);
      next[v.key] = {
        ...cur,
        enabled: presetMode === 'all' ? true : v.category === presetMode,
      };
    }
    onChangeControls(next);
  };

  const handleGroupUpdate = (
    cat: VariableCategory,
    patch: Partial<{ enabled: boolean; weight: number; minThreshold: number }>,
  ) => {
    const next = { ...controls };
    for (const v of activeVariables) {
      if (v.category !== cat) continue;
      const cur = getControl(v);
      next[v.key] = { ...cur, ...patch };
    }
    onChangeControls(next);
  };

  const handleArrivalDateChange = (iso: string) => {
    onChangeArrivalDate(iso);
    const mapped = getPlanetaryTimeInfo(iso, body);
    onChangeTargetStartDay(mapped.destDay);
  };

  const handleCreateCustomVariable = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanKey = newVarKey.trim().replace(/\s+/g, '_');
    const cleanLabel = newVarLabel.trim() || cleanKey;
    if (!cleanKey) return;
    const rangeVal = Math.max(0.01, Number(newVarRange) || 10);
    onRegisterCustomVariable({
      key: cleanKey,
      label: cleanLabel,
      shortLabel: cleanLabel.slice(0, 14),
      category: newVarCategory,
      isDynamic: newVarCategory === 'dynamic',
      unit: newVarUnit.trim(),
      toleranceRange: rangeVal,
      decimals: 2,
      defaultWeight: 0.08,
      defaultMinThreshold: 55,
      defaultEnabled: true,
      description: `User-registered variable (${cleanKey}) across Moon/Mars/Earth schemas.`,
    });
    setNewVarKey('');
    setNewVarLabel('');
    setNewVarUnit('');
    setNewVarRange('10');
    setShowAddVarForm(false);
  };

  const handleRunSearch = () => {
    setSearchedBody(body);
    setRecalcTick((t) => t + 1);
  };

  if (!activeSite) return null;

  const targetEndDay = ((targetStartDay - 1 + durationDays - 1) % bodyInfo.cycleDays) + 1;

  const continents = [
    'All',
    'North America',
    'Latin America',
    'Europe',
    'Africa',
    'Asia',
    'Oceania',
    'Antarctica',
  ];

  const geoCategories = [
    { value: 'All', label: 'All Geo Categories' },
    { value: 'DIRECT', label: 'Direct Target Analogs Only' },
    { value: 'Volcanic & Basaltic', label: 'Volcanic & Basaltic' },
    { value: 'Impact Structure', label: 'Impact Structure' },
    { value: 'Hyper-Arid & Evaporite', label: 'Hyper-Arid & Evaporite' },
    { value: 'Polar & Permafrost', label: 'Polar & Permafrost' },
    { value: 'Lacustrine & Deltaic', label: 'Lacustrine & Deltaic' },
  ];

  const displayedRankedRegions = evaluatedRegions.slice(0, 150);

  return (
    <div className="mx-auto flex w-full max-w-[1600px] flex-col lg:flex-row">
      {/* LEFT PARAMETER & REAL-TIME PRIORITY RAIL */}
      <aside className="w-full shrink-0 border-b border-slate-200 bg-white lg:w-[440px] lg:border-r lg:border-b-0">
        <div className="flex flex-col gap-5 p-4 md:p-5">
          {/* Step 1: Planetary Destination Switcher */}
          <section className="space-y-2.5 border-b border-slate-200 pb-4">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-[0.05em] text-slate-500">
                01. Planetary Destination
              </span>
              <button
                type="button"
                onClick={onBackTo3DExplorer}
                className="inline-flex items-center gap-1 text-xs font-medium text-violet-700 hover:text-violet-900 cursor-pointer whitespace-nowrap shrink-0"
              >
                <ArrowLeft className="h-3 w-3" />
                3D Globe View
              </button>
            </div>
            <div className="grid grid-cols-2 gap-1.5 rounded-lg border border-slate-200 bg-slate-100 p-1">
              {(['moon', 'mars'] as CelestialBodyId[]).map((bId) => {
                const info = PLANETARY_OVERVIEWS[bId];
                const active = bId === body;
                return (
                  <button
                    key={bId}
                    type="button"
                    onClick={() => onSwitchBody(bId)}
                    className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {info.name} ({info.cycleDays}d)
                  </button>
                );
              })}
            </div>
          </section>

          {/* Step 2: Target Landing Region */}
          <section className="space-y-2 border-b border-slate-200 pb-4">
            <label
              htmlFor="target-site-select"
              className="block text-[11px] font-semibold uppercase tracking-[0.05em] text-slate-500"
            >
              02. Target Landing Region
            </label>
            <select
              id="target-site-select"
              value={activeSite.id}
              onChange={(e) => onSelectSite(e.target.value)}
              className="h-9 w-full rounded-md border border-slate-300 bg-white px-3 text-xs text-slate-900 focus:border-violet-600 focus:outline-none"
            >
              {bodySites.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            <div className="space-y-0.5 font-mono text-[11px] text-slate-600 tabular-nums">
              <div>
                Coords: {activeSite.coordinatesLabel} · Elev: {activeSite.elevationM.toFixed(1)} m
              </div>
              {body === 'moon' ? (
                <div className="text-slate-500">
                  Slope {(activeSite.metrics.slopeDeg ?? 0).toFixed(2)}° · SiO₂{' '}
                  {(activeSite.metrics.sio2Pct ?? 0).toFixed(1)}% · FeO{' '}
                  {(activeSite.metrics.feoPct ?? 0).toFixed(1)}% · Al₂O₃{' '}
                  {(activeSite.metrics.al2o3Pct ?? 0).toFixed(1)}%
                </div>
              ) : (
                <div className="text-slate-500">
                  Slope {(activeSite.metrics.slopeDeg ?? 0).toFixed(2)}° · Clays{' '}
                  {(activeSite.metrics.clayIndex ?? 0).toFixed(2)} · Sulfates{' '}
                  {(activeSite.metrics.sulfateIndex ?? 0).toFixed(2)} · H₂O{' '}
                  {(activeSite.metrics.subsurfaceWaterPct ?? 0).toFixed(1)}%
                </div>
              )}
            </div>
          </section>

          {/* Step 3: Arrival Date & Simulation Window (D Days) */}
          <section className="space-y-3 border-b border-slate-200 pb-4">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-[0.05em] text-slate-500">
                03. Arrival &amp; Simulation Window
              </span>
              <Calendar className="h-3.5 w-3.5 text-slate-400" />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label
                  htmlFor="arrival-date-input"
                  className="mb-1 block text-[11px] font-medium text-slate-600"
                >
                  Mission Arrival Date
                </label>
                <input
                  id="arrival-date-input"
                  type="date"
                  value={arrivalDate}
                  onChange={(e) => handleArrivalDateChange(e.target.value)}
                  className="h-9 w-full rounded border border-slate-300 bg-white px-2.5 font-mono text-xs text-slate-900 tabular-nums focus:border-violet-600 focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="cycle-day-input"
                  className="mb-1 block text-[11px] font-medium text-slate-600"
                >
                  Start Day (1–{bodyInfo.cycleDays})
                </label>
                <input
                  id="cycle-day-input"
                  type="number"
                  min={1}
                  max={bodyInfo.cycleDays}
                  value={targetStartDay}
                  onChange={(e) =>
                    onChangeTargetStartDay(
                      Math.max(1, Math.min(bodyInfo.cycleDays, Number(e.target.value) || 1)),
                    )
                  }
                  className="h-9 w-full rounded border border-slate-300 bg-white px-2.5 font-mono text-xs text-slate-900 tabular-nums focus:border-violet-600 focus:outline-none"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-xs">
                <label htmlFor="duration-slider" className="font-medium text-slate-700">
                  Simulation Duration D (1–365d)
                </label>
                <div className="flex items-center gap-1">
                  <input
                    aria-label="Simulation duration numeric input"
                    type="number"
                    min={1}
                    max={365}
                    value={durationDays}
                    onChange={(e) =>
                      onChangeDurationDays(
                        Math.max(1, Math.min(365, Number(e.target.value) || 1)),
                      )
                    }
                    className="w-14 rounded border border-slate-300 bg-white px-1.5 py-0.5 text-right font-mono text-xs font-semibold text-violet-700 tabular-nums focus:border-violet-600 focus:outline-none"
                  />
                  <span className="font-mono text-[11px] text-slate-500">d</span>
                </div>
              </div>
              <input
                id="duration-slider"
                type="range"
                min={1}
                max={90}
                step={1}
                value={Math.min(90, durationDays)}
                onChange={(e) => onChangeDurationDays(Number(e.target.value))}
                style={
                  {
                    '--slider-pct': `${(((Math.min(90, durationDays) - 1) / (90 - 1)) * 100).toFixed(1)}%`,
                  } as React.CSSProperties
                }
                className="analocs-slider"
              />
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="tolerance-slider" className="font-medium text-slate-700">
                  Window Day Tolerance
                </label>
                <span className="font-mono font-semibold text-[#c84336] tabular-nums">
                  {windowTolerancePct}%
                </span>
              </div>
              <input
                id="tolerance-slider"
                type="range"
                min={20}
                max={100}
                step={5}
                value={windowTolerancePct}
                onChange={(e) => onChangeWindowTolerancePct(Number(e.target.value))}
                style={
                  {
                    '--slider-pct': `${(((windowTolerancePct - 20) / (100 - 20)) * 100).toFixed(1)}%`,
                  } as React.CSSProperties
                }
                className="analocs-slider slider-salmon"
              />
              <p className="text-[11px] text-slate-500">
                Min % of Earth campaign days passing all enabled dynamic thresholds.
              </p>
            </div>

            <div className="rounded border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-[11px] text-slate-700 tabular-nums space-y-0.5">
              <div>
                {bodyInfo.name} Window: Day {targetStartDay} to Day {targetEndDay} ({durationDays}d)
              </div>
              <div className="font-medium text-[#c84336]">{timeInfo.badgeText}</div>
            </div>
          </section>

          {/* Step 4: Scalable Variable Priority & Threshold Controls */}
          <section className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-[0.05em] text-slate-500">
                  04. Weights &amp; Thresholds
                </span>
                <span className="rounded-full bg-slate-100 px-2 py-0.5 font-mono text-[10px] font-medium text-slate-600 tabular-nums">
                  {enabledVariables.length}/{activeVariables.length}
                </span>
              </div>
              <div className="ml-auto flex flex-wrap items-center gap-1">
                <div className="flex items-center rounded-md border border-slate-200 bg-slate-100 p-0.5">
                  <button
                    type="button"
                    onClick={() => setSearchMode('basic')}
                    aria-pressed={searchMode === 'basic'}
                    className={`rounded px-2 py-1 text-[10px] font-semibold transition-colors cursor-pointer ${
                      searchMode === 'basic'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Basic
                  </button>
                  <button
                    type="button"
                    onClick={() => setSearchMode('advanced')}
                    aria-pressed={searchMode === 'advanced'}
                    className={`rounded px-2 py-1 text-[10px] font-semibold transition-colors cursor-pointer ${
                      searchMode === 'advanced'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Advanced
                  </button>
                </div>
                <select
                  aria-label="Apply a mission preset"
                  defaultValue=""
                  onChange={(e) => {
                    const preset = MISSION_PRESETS.find((item) => item.id === e.target.value);
                    if (preset) onChangeControls({ ...controls, ...preset.controls });
                    e.target.value = '';
                  }}
                  className="h-8 max-w-[150px] rounded-md border border-slate-200 bg-white px-2 text-[10px] text-slate-700 focus:border-violet-600 focus:outline-none"
                >
                  <option value="" disabled>Presets</option>
                  {MISSION_PRESETS.map((preset) => (
                    <option key={preset.id} value={preset.id} title={preset.summary}>
                      {preset.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => setShowAddVarForm((v) => !v)}
                  className="inline-flex h-8 items-center gap-1 rounded-md border border-slate-200 bg-white px-2 text-[10px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  + Variable
                </button>
                <button
                  type="button"
                  onClick={onResetControls}
                  className="inline-flex h-8 items-center gap-1 rounded-md px-2 text-[10px] font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                >
                  <RotateCcw className="h-3 w-3" />
                  Reset
                </button>
              </div>
            </div>

            {/* + Variable Runtime Schema Extender Form */}
            {showAddVarForm && (
              <form
                onSubmit={handleCreateCustomVariable}
                className="rounded-lg border border-violet-200 bg-violet-50/50 p-3 space-y-2 text-xs"
              >
                <div className="font-semibold text-violet-950">
                  Register Custom Variable in Active Schema
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    required
                    value={newVarKey}
                    onChange={(e) => setNewVarKey(e.target.value)}
                    placeholder="Key (e.g. perchlorate_pct)"
                    className="rounded border border-slate-300 bg-white px-2 py-1 font-mono text-[11px] text-slate-900 focus:border-violet-600 focus:outline-none"
                  />
                  <input
                    type="text"
                    required
                    value={newVarLabel}
                    onChange={(e) => setNewVarLabel(e.target.value)}
                    placeholder="Display Name"
                    className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px] text-slate-900 focus:border-violet-600 focus:outline-none"
                  />
                  <input
                    type="text"
                    value={newVarUnit}
                    onChange={(e) => setNewVarUnit(e.target.value)}
                    placeholder="Unit (%, m, TIU)"
                    className="rounded border border-slate-300 bg-white px-2 py-1 font-mono text-[11px] text-slate-900 focus:border-violet-600 focus:outline-none"
                  />
                  <input
                    type="number"
                    step="0.1"
                    min="0.01"
                    value={newVarRange}
                    onChange={(e) => setNewVarRange(e.target.value)}
                    placeholder="Scale R"
                    title="Normalization tolerance denominator R"
                    className="rounded border border-slate-300 bg-white px-2 py-1 font-mono text-[11px] text-slate-900 focus:border-violet-600 focus:outline-none"
                  />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <select
                    value={newVarCategory}
                    onChange={(e) => setNewVarCategory(e.target.value as VariableCategory)}
                    className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px] text-slate-800 focus:border-violet-600 focus:outline-none"
                  >
                    <option value="topography">Group: Topography</option>
                    <option value="geology">Group: Geology &amp; Chemistry</option>
                    <option value="dynamic">Group: Dynamic / Climate</option>
                  </select>
                  <button
                    type="submit"
                    className="rounded bg-violet-600 px-3 py-1 text-[11px] font-semibold text-white hover:bg-violet-700 cursor-pointer"
                  >
                    Register
                  </button>
                </div>
              </form>
            )}

            {searchMode === 'basic' ? (
              /* BASIC 3-CATEGORY CONTROLS */
              <div className="space-y-3 pt-1">
                {BASIC_GROUPS.map((grp) => {
                  const groupVars = activeVariables.filter((v) => v.category === grp.id);
                  const groupEnabledCount = groupVars.filter((v) => getControl(v).enabled).length;
                  const anyEnabled = groupEnabledCount > 0;
                  const avgWeight =
                    groupVars.length > 0
                      ? groupVars.reduce((acc, v) => acc + getControl(v).weight, 0) / groupVars.length
                      : 0.1;
                  const avgThresh =
                    groupVars.length > 0
                      ? Math.round(
                          groupVars.reduce((acc, v) => acc + getControl(v).minThreshold, 0) /
                            groupVars.length,
                        )
                      : 60;

                  return (
                    <div
                      key={grp.id}
                      className={`rounded-lg border p-3 space-y-2 transition-opacity ${
                        anyEnabled
                          ? 'border-slate-200 bg-slate-50/60'
                          : 'border-slate-200 bg-slate-50/30 opacity-60'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <label className="flex items-start gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={anyEnabled}
                            onChange={(e) =>
                              handleGroupUpdate(grp.id, { enabled: e.target.checked })
                            }
                            className="mt-0.5 h-3.5 w-3.5 accent-violet-600 cursor-pointer"
                          />
                          <div>
                            <div className="text-xs font-semibold text-slate-900">
                              {grp.label} ({groupEnabledCount}/{groupVars.length})
                            </div>
                            <p className="text-[11px] text-slate-500">{grp.subtitle}</p>
                          </div>
                        </label>
                      </div>

                      <div className="space-y-1">
                        <div className="flex justify-between text-[11px] text-slate-600">
                          <span>Group Priority Weight</span>
                          <span className="font-mono font-semibold text-violet-700 tabular-nums">
                            {avgWeight.toFixed(2)}
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={0.4}
                          step={0.01}
                          value={avgWeight}
                          onChange={(e) =>
                            handleGroupUpdate(grp.id, { weight: Number(e.target.value) })
                          }
                          aria-label={`${grp.label} group priority weight`}
                          style={
                            {
                              '--slider-pct': `${((avgWeight / 0.4) * 100).toFixed(1)}%`,
                            } as React.CSSProperties
                          }
                          className="analocs-slider"
                        />
                      </div>

                      <div className="space-y-1">
                        <div className="flex justify-between text-[11px] text-slate-600">
                          <span>Group Min Threshold</span>
                          <span className="font-mono text-[#c84336] tabular-nums">{avgThresh}%</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={95}
                          step={5}
                          value={avgThresh}
                          onChange={(e) =>
                            handleGroupUpdate(grp.id, { minThreshold: Number(e.target.value) })
                          }
                          aria-label={`${grp.label} group min threshold`}
                          style={
                            {
                              '--slider-pct': `${((avgThresh / 95) * 100).toFixed(1)}%`,
                            } as React.CSSProperties
                          }
                          className="analocs-slider slider-salmon"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              /* ADVANCED PER-VARIABLE CONTROLS */
              <>
                <div className="flex items-center justify-between gap-2 border-b border-slate-200">
                  {(
                    [
                      { id: 'all', label: `All (${activeVariables.length})` },
                      { id: 'topography', label: 'Topo' },
                      { id: 'geology', label: 'Geology' },
                      { id: 'dynamic', label: 'Dynamic' },
                    ] as const
                  ).map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setVarCategoryFilter(cat.id)}
                      className={`border-b-2 px-1 py-2 text-[10px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        varCategoryFilter === cat.id
                          ? 'border-violet-600 text-violet-700'
                          : 'border-transparent text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {cat.label}
                    </button>
                  ))}
                  <div className="ml-auto flex shrink-0 items-center gap-2 text-[10px]">
                    <button
                      type="button"
                      onClick={() => handleQuickEnablePreset('all')}
                      className="cursor-pointer whitespace-nowrap text-slate-600 hover:text-violet-700"
                    >
                      Enable all
                    </button>
                    <span className="text-slate-300">·</span>
                    <button
                      type="button"
                      disabled={varCategoryFilter === 'all'}
                      onClick={() => handleQuickEnablePreset(varCategoryFilter)}
                      className="cursor-pointer whitespace-nowrap text-slate-600 hover:text-violet-700 disabled:cursor-not-allowed disabled:text-slate-400"
                    >
                      Solo this category
                    </button>
                  </div>
                </div>

                {/* Individual Variable Sliders with Checkbox */}
                <div className="space-y-2 pt-1">
                  {visibleVariables.map((v) => {
                    const ctrl = getControl(v);
                    const normPct =
                      ctrl.enabled && totalRawWeight > 0
                        ? Math.round((ctrl.weight / totalRawWeight) * 1000) / 10
                        : 0;
                    const destVal = Number(activeSite.metrics[v.key] ?? 0);

                    return (
                      <div
                        key={v.key}
                        className={`rounded-lg border px-3 py-2.5 space-y-2 transition-opacity ${
                          ctrl.enabled
                            ? 'border-slate-200 bg-white'
                            : 'border-slate-200 bg-slate-50 opacity-60'
                        }`}
                      >
                        <div className="flex items-baseline justify-between gap-2">
                          <label className="flex min-w-0 items-center gap-2 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={ctrl.enabled}
                              onChange={(e) => handleToggleVariable(v, e.target.checked)}
                              className="h-3.5 w-3.5 shrink-0 accent-violet-600 cursor-pointer"
                            />
                            <span className="truncate text-[11px] font-semibold text-slate-900">
                              {v.label}
                            </span>
                            <span className={`shrink-0 rounded px-1 py-0.5 font-mono text-[9px] font-semibold ${
                              v.isDynamic ? 'bg-violet-50 text-violet-700' : 'bg-slate-100 text-slate-600'
                            }`}>
                              {v.isDynamic ? 'DYN' : 'STAT'}
                            </span>
                            <span className="truncate font-mono text-[10px] text-slate-500 tabular-nums">
                              Target: {destVal.toFixed(v.decimals)}
                              {v.unit ? ` ${v.unit}` : ''}
                            </span>
                          </label>
                          <div className="shrink-0 text-right font-mono text-[10px] tabular-nums">
                            <span className="font-semibold text-violet-700">
                              w = {ctrl.weight.toFixed(2)}
                            </span>{' '}
                            <span className="text-slate-500">({normPct.toFixed(1)}%)</span>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                          <div className="min-w-0 space-y-1">
                            <div className="flex justify-between gap-2 text-[10px] text-slate-600">
                              <span className="truncate">Priority Weight</span>
                              <span className="shrink-0 font-mono tabular-nums">
                                {ctrl.weight.toFixed(2)}
                              </span>
                            </div>
                            <input
                              type="range"
                              min={0}
                              max={0.4}
                              step={0.01}
                              value={ctrl.weight}
                              onChange={(e) => handleWeightChange(v, Number(e.target.value))}
                              aria-label={`${v.label} priority weight`}
                              style={
                                {
                                  '--slider-pct': `${((ctrl.weight / 0.4) * 100).toFixed(1)}%`,
                                } as React.CSSProperties
                              }
                              className="analocs-slider"
                            />
                          </div>
                          <div className="min-w-0 space-y-1">
                            <div className="flex justify-between gap-2 text-[10px] text-slate-600">
                              <span className="truncate">Min Threshold</span>
                              <span className="shrink-0 font-mono text-[#c84336] tabular-nums">
                                {ctrl.minThreshold}%
                              </span>
                            </div>
                            <input
                              type="range"
                              min={0}
                              max={95}
                              step={5}
                              value={ctrl.minThreshold}
                              onChange={(e) => handleThresholdChange(v, Number(e.target.value))}
                              aria-label={`${v.label} minimum threshold`}
                              style={
                                {
                                  '--slider-pct': `${((ctrl.minThreshold / 95) * 100).toFixed(1)}%`,
                                } as React.CSSProperties
                              }
                              className="analocs-slider slider-salmon"
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}

            {/* Explicit Run / Recalculate 4D Search Button */}
            <div className="pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={handleRunSearch}
                className="flex w-full items-center justify-center gap-2 rounded-md bg-violet-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-violet-700 cursor-pointer"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                Run / Recalculate 4D Search
              </button>
            </div>
          </section>
        </div>
      </aside>

      {/* MAIN SCIENTIFIC TELEMETRY & ANALOG COMPARISON STAGE */}
      <main className="flex-1 min-w-0 space-y-6 p-4 md:p-6">
        {/* Top Target Banner + 3D Mini-Globe + Actions */}
        <section className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-white p-4 xl:grid-cols-[1fr_220px]">
          <div className="flex flex-col justify-between gap-3">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2 font-mono text-xs text-slate-500">
                <span>{bodyInfo.name.toUpperCase()}</span>
                <span aria-hidden="true">·</span>
                <span>{activeSite.region}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{activeSite.coordinatesLabel}</span>
              </div>
              <h1 className="text-xl font-bold tracking-tight text-slate-900 md:text-2xl">
                {activeSite.name}
              </h1>
              <p className="text-sm text-slate-600">{activeSite.geologySummary}</p>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => onOpenFormulaDbModal(activeEvaluatedEarth)}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Database className="h-3.5 w-3.5 text-violet-600" />
                DB &amp; API Contract
              </button>

              <button
                type="button"
                onClick={onOpenImporter}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Upload className="h-3.5 w-3.5 text-violet-600" />
                Import CSV / JSON
              </button>
              {activeEvaluatedEarth && (
                <button
                  type="button"
                  onClick={() => onExportBrief(evaluatedRegions, activeEvaluatedEarth)}
                  className="inline-flex items-center gap-1.5 rounded-md bg-violet-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-violet-700 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Download className="h-3.5 w-3.5" />
                  Export Mission Brief
                </button>
              )}
            </div>
          </div>

          {/* 3D Mini-Globe Reference Locked to Target Site */}
          <div className="h-[150px] overflow-hidden rounded-lg border border-slate-200 bg-[#070B14] xl:h-full">
            <PlanetaryViewport
              body={body}
              mode="mini"
              sites={bodySites}
              selectedSiteId={activeSite.id}
              onSelectSite={onSelectSite}
            />
          </div>
        </section>

        {!hasSearched && (
          <div
            role="status"
            className="rounded-lg border border-violet-200 bg-violet-50 px-4 py-3 text-xs text-violet-900"
          >
            Configure the mission, then run the 4D search to evaluate terrestrial analogs across
            the 365-day calendar.
          </div>
        )}

        {/* 4-Column KPI Summary Strip */}
        <section className="grid grid-cols-1 items-stretch gap-3 md:grid-cols-2 lg:grid-cols-3">
          <div className="h-full min-w-0 rounded-lg border border-slate-200 bg-white p-4">
            <div className="font-mono text-[11px] uppercase tracking-wider text-slate-500">
              Compatible Earth Regions
            </div>
            <div className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
              {hasSearched ? compatibleCount : '—'}{' '}
              <span className="text-sm font-normal text-slate-400">
                / {filteredEarthRegions.length}
              </span>
            </div>
            <div className="mt-1 text-xs text-slate-500">
              {hasSearched
                ? `Passing all ${enabledVariables.length} active vars & ${windowTolerancePct}% tolerance`
                : 'Run the search to evaluate active variables and thresholds'}
            </div>
          </div>

          <div className="h-full min-w-0 rounded-lg border border-slate-200 bg-white p-4">
            <div className="font-mono text-[11px] uppercase tracking-wider text-slate-500">
              Selected Earth Analog
            </div>
            <div className="mt-1 flex items-center gap-1.5">
              <span className="truncate text-base font-bold text-slate-900">
                {activeEvaluatedEarth ? activeEvaluatedEarth.region.name : '—'}
              </span>
              {activeEvaluatedEarth?.isDirectAnalog && (
                <span className="shrink-0 rounded bg-violet-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-violet-800">
                  Direct
                </span>
              )}
            </div>
            <div className="mt-1 font-mono text-xs tabular-nums">
              {activeEvaluatedEarth ? (
                <span
                  className={
                    activeEvaluatedEarth.status === 'meets'
                      ? 'inline-flex rounded bg-violet-100 px-1.5 py-0.5 font-semibold text-violet-800'
                      : 'inline-flex rounded bg-[#fff1f2] px-1.5 py-0.5 font-semibold text-[#c84336]'
                  }
                >
                  {activeEvaluatedEarth.bestWindow.weightedSimilarityPct.toFixed(1)}% Weighted
                  Similarity
                </span>
              ) : (
                'No regions match filters'
              )}
            </div>
          </div>

          <div className="h-full min-w-0 rounded-lg border border-slate-200 bg-white p-4">
            <div className="font-mono text-[11px] uppercase tracking-wider text-slate-500">
              Optimal Earth Window &amp; Season
            </div>
            <div className="mt-1 font-mono text-xl font-bold text-slate-900 tabular-nums">
              {activeEvaluatedEarth ? activeEvaluatedEarth.bestWindow.earthWindowLabel : '—'}
            </div>
            <div className="mt-1 font-mono text-xs text-slate-500 tabular-nums">
              {activeEvaluatedEarth
                ? `${activeEvaluatedEarth.longestSeasonDays}d season · ${activeEvaluatedEarth.bestWindow.daysMeetingTolerance}/${durationDays}d (${activeEvaluatedEarth.bestWindow.toleranceCoveragePct.toFixed(0)}%) pass`
                : '365-day terrestrial calendar'}
            </div>
          </div>

          <div className="h-full min-w-0 rounded-lg border border-slate-200 bg-white p-4">
            <div className="font-mono text-[11px] uppercase tracking-wider text-slate-500">
              Robustness (Min Variable)
            </div>
            <div className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
              {activeEvaluatedEarth
                ? `${activeEvaluatedEarth.bestWindow.minVariableSimilarityPct.toFixed(1)}%`
                : '—'}
            </div>
            <div className="mt-1 text-xs font-mono">
              {activeEvaluatedEarth ? (
                <span
                  className={
                    activeEvaluatedEarth.status === 'meets'
                      ? 'inline-flex rounded bg-violet-100 px-1.5 py-0.5 text-violet-800'
                      : 'inline-flex rounded bg-[#fff1f2] px-1.5 py-0.5 text-[#c84336]'
                  }
                >
                  {activeEvaluatedEarth.status === 'meets'
                    ? '● Meets All Thresholds'
                    : '▲ Below Minimum Threshold'}
                </span>
              ) : (
                '—'
              )}
            </div>
          </div>
        </section>

        {/* Global Map + Ranked Earth Analog Regions Split */}
        <section className="grid grid-cols-1 gap-5 xl:grid-cols-[1.25fr_0.95fr]">
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <EarthGlobalMap
              evaluatedRegions={evaluatedRegions}
              selectedEarthId={activeEvaluatedEarth?.region.id ?? ''}
              onSelectEarth={(id) => setSelectedEarthId(id)}
            />
          </div>

          <div className="flex flex-col rounded-xl border border-slate-200 bg-white p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200">
              <div className="flex items-center gap-1.5">
                <Globe className="h-4 w-4 text-violet-600" />
                <h3 className="text-sm font-semibold text-slate-900">
                  Ranked Earth Analogs ({evaluatedRegions.length})
                </h3>
              </div>
              <Filter className="h-3.5 w-3.5 text-slate-400" />
            </div>

            {/* Continent & Geological Category Filters */}
            <div className="grid grid-cols-2 gap-2 py-3">
              <select
                aria-label="Filter by continent"
                value={continentFilter}
                onChange={(e) => setContinentFilter(e.target.value)}
                className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-violet-600 focus:outline-none"
              >
                {continents.map((c) => (
                  <option key={c} value={c}>
                    {c === 'All' ? 'All Continents' : c}
                  </option>
                ))}
              </select>
              <select
                aria-label="Filter by geological category"
                value={geoCategoryFilter}
                onChange={(e) => setGeoCategoryFilter(e.target.value)}
                className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-violet-600 focus:outline-none"
              >
                {geoCategories.map((g) => (
                  <option key={g.value} value={g.value}>
                    {g.label}
                  </option>
                ))}
              </select>
            </div>

            {evaluatedRegions.length > 150 && (
              <div className="mb-2 rounded border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono text-[10px] text-slate-500">
                Showing top 150 of {evaluatedRegions.length} matching regions for fast scrolling
              </div>
            )}

            {/* Ranked Earth List */}
            <div className="max-h-[475px] flex-1 space-y-1.5 overflow-y-auto pr-1">
              {displayedRankedRegions.length === 0 ? (
                <div className="rounded border border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
                  No terrestrial regions match the selected continent and geological filters.
                </div>
              ) : (
                displayedRankedRegions.map((item, rank) => {
                  const isActive = activeEvaluatedEarth?.region.id === item.region.id;
                  return (
                    <button
                      key={item.region.id}
                      type="button"
                      onClick={() => setSelectedEarthId(item.region.id)}
                      className={`w-full rounded-lg border px-3 py-2.5 text-left transition-colors cursor-pointer ${
                        isActive
                          ? 'border-violet-600 bg-violet-50/60'
                          : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-baseline justify-between gap-2">
                        <div className="min-w-0 flex items-center gap-1.5">
                          <span className="font-mono text-[11px] text-slate-400 tabular-nums shrink-0">
                            {String(rank + 1).padStart(2, '0')}.
                          </span>
                          <span className="text-xs font-semibold text-slate-900 truncate">
                            {item.region.name}
                          </span>
                          {item.isDirectAnalog && (
                            <span
                              className="inline-flex items-center gap-0.5 rounded bg-violet-100 px-1.5 py-0.5 font-mono text-[9.5px] font-semibold text-violet-800 shrink-0"
                              title="Curated direct analog for the active planetary site"
                            >
                              Direct
                            </span>
                          )}
                        </div>
                        <span
                          className={`font-mono text-xs font-bold tabular-nums shrink-0 ${
                            item.status === 'meets' ? 'text-violet-700' : 'text-[#c84336]'
                          }`}
                        >
                          {item.bestWindow.weightedSimilarityPct.toFixed(1)}%
                        </span>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-slate-500 tabular-nums">
                        <span>
                          {item.region.country} · {item.region.geologicalCategory}
                        </span>
                        <span>
                          <span
                            className={`rounded px-1.5 py-0.5 font-sans text-[10px] font-medium ${
                              item.status === 'meets'
                                ? 'bg-violet-100 text-violet-800'
                                : 'bg-[#fff1f2] text-[#c84336]'
                            }`}
                          >
                            {item.status === 'meets' ? 'Meets' : 'Below'}
                          </span>
                          {item.longestSeasonDays > 0
                            ? ` · ${item.longestSeasonDays}d season · `
                            : ' · '}
                          {item.bestWindow.earthWindowLabel}
                        </span>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </section>

        {/* Global Data Analyses */}
        <GlobalAnalyticsPanel
          evaluatedRegions={evaluatedRegions}
          activeSite={activeSite}
          selectedEarthId={activeEvaluatedEarth?.region.id ?? ''}
          onSelectEarth={(id) => setSelectedEarthId(id)}
          durationDays={durationDays}
        />

        {/* Detailed Comparison Workspace for Active Earth Analog */}
        {activeEvaluatedEarth && (
          <section className="rounded-xl border border-slate-200 bg-white p-4 md:p-5 space-y-5">
            {/* Active Earth Header & Tabs */}
            <div className="flex flex-col items-stretch gap-3 border-b border-slate-200 pb-4">
              <div className="w-full min-w-0 space-y-2">
                <div className="flex flex-wrap items-center gap-2 font-mono text-xs text-slate-500">
                  <span className="rounded bg-violet-100 px-2 py-0.5 text-[11px] font-semibold text-violet-800">
                    SELECTED EARTH ANALOG
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">
                    {activeEvaluatedEarth.region.coordinatesLabel} · SRTM{' '}
                    {activeEvaluatedEarth.region.elevationM.toFixed(1)} m
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="min-w-0 break-words text-lg font-bold leading-[1.35] text-slate-900">
                    {formatEarthAnalogHeading(activeEvaluatedEarth.region)}
                  </h2>
                  {activeEvaluatedEarth.isDirectAnalog && (
                    <span className="rounded bg-violet-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-violet-800">
                      Direct Target Analog
                    </span>
                  )}
                </div>
                <p className="break-words text-xs leading-[1.35] text-slate-600">
                  {activeEvaluatedEarth.region.fieldNotes}
                </p>
              </div>

              {/* Detail Tabs */}
              <div className="flex w-full flex-wrap items-center justify-start gap-x-4 gap-y-1 border-b border-slate-200">
                {(
                  [
                    { id: 'variables', label: 'Variables & Seasons' },
                    { id: 'timeseries', label: '365d Time Series & Windows' },
                    { id: 'table', label: 'Comparison Matrix' },
                    { id: 'traceability', label: 'SHA-256, Sources & Limits' },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setDetailTab(t.id)}
                    className={`border-b-2 px-1 py-2 text-left text-xs font-medium leading-[1.35] transition-colors cursor-pointer ${
                      detailTab === t.id
                        ? 'border-violet-600 text-violet-700'
                        : 'border-transparent text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            {/* TAB 1: Variable Cards + Radar Calibration Chart + Compatible Seasons Table */}
            {detailTab === 'variables' && (
              <div className="space-y-6">
                <div className="space-y-4">
                  <div className="grid grid-cols-1 items-stretch gap-4 md:grid-cols-2 lg:grid-cols-3">
                    {activeEvaluatedEarth.bestWindow.variableEvaluations.map((ev) => (
                      <div
                        key={ev.key}
                        className={`h-full min-w-0 rounded-lg border p-4 space-y-2 ${
                          ev.enabled
                            ? 'border-slate-200 bg-slate-50/70'
                            : 'border-slate-200 bg-slate-50/30 opacity-55'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 leading-[1.35]">
                            <div className="break-words text-xs font-semibold leading-[1.35] text-slate-900">
                              {ev.label}
                            </div>
                            <div className="break-words font-mono text-[10px] leading-[1.35] text-slate-500">
                              {ev.enabled
                                ? `${ev.isDynamic ? 'DYNAMIC (WINDOW)' : 'STATIC'} · Min ${ev.minThresholdPct}% · w=${(ev.weightNormalized * 100).toFixed(1)}%`
                                : 'DISABLED IN SEARCH'}
                            </div>
                          </div>
                          <span
                            className={`shrink-0 font-mono text-sm font-bold tabular-nums ${
                              !ev.enabled
                                ? 'text-slate-400'
                                : ev.passesThreshold
                                  ? 'text-violet-700'
                                  : 'text-[#c84336]'
                            }`}
                          >
                            {ev.similarityPct.toFixed(1)}%
                          </span>
                        </div>

                        {/* Progress Bar */}
                        <div className="relative h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                          <div
                            className={`h-full transition-all duration-150 ${
                              !ev.enabled
                                ? 'bg-slate-400'
                                : ev.passesThreshold
                                  ? 'bg-violet-600'
                                  : 'bg-[#fa8072]'
                            }`}
                            style={{ width: `${Math.min(100, Math.max(0, ev.similarityPct))}%` }}
                          />
                          {ev.enabled && (
                            <div
                              className="absolute top-0 bottom-0 w-0.5 bg-slate-900"
                              style={{ left: `${ev.minThresholdPct}%` }}
                              title={`Min threshold ${ev.minThresholdPct}%`}
                            />
                          )}
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 font-mono text-[11px] leading-[1.35] text-slate-600 tabular-nums">
                          <span className="min-w-0 break-words">
                            Earth: {ev.earthValue} {ev.unit}
                          </span>
                          <span className="min-w-0 break-words">
                            Target: {ev.targetValue} {ev.unit}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="min-w-0 rounded-lg border border-slate-200 bg-white p-4">
                    <RadarComparisonChart
                      evaluations={activeEvaluatedEarth.bestWindow.variableEvaluations}
                      earthName={activeEvaluatedEarth.region.name}
                      targetName={activeSite.name}
                    />
                  </div>
                </div>

                {/* Compatible Seasons & Optimal Sub-Windows (365d) */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <Layers className="h-4 w-4 text-violet-600" />
                      <h3 className="text-sm font-semibold text-slate-900">
                        Compatible Seasons &amp; Optimal Sub-Windows (365d Circular Calendar)
                      </h3>
                    </div>
                    <span className="font-mono text-xs text-slate-500 tabular-nums">
                      Longest Contiguous Span: {activeEvaluatedEarth.longestSeasonDays}d
                    </span>
                  </div>

                  {activeEvaluatedEarth.compatibleSeasons.length === 0 ? (
                    <div className="rounded-lg border border-[#fa8072]/50 bg-[#fa8072]/10 p-4 text-xs leading-[1.35] text-[#9c3024]">
                      No 365-day terrestrial season simultaneously satisfies every active minimum
                      threshold and the {windowTolerancePct}% window-day tolerance. Relax a strict
                      threshold or lower Window Day Tolerance to unlock compatible seasons.
                    </div>
                  ) : (
                    <div className="overflow-x-auto rounded-lg border border-slate-200">
                      <table className="w-full text-left text-xs">
                        <thead className="border-b border-slate-200 bg-slate-50 font-mono text-[11px] text-slate-600">
                          <tr>
                            <th className="px-3 py-2.5">Season</th>
                            <th className="px-3 py-2.5">Compatible Calendar Span (365d)</th>
                            <th className="px-3 py-2.5">Contiguous Duration</th>
                            <th className="px-3 py-2.5">Best {durationDays}-Day Test Block</th>
                            <th className="px-3 py-2.5">Days On Threshold</th>
                            <th className="px-3 py-2.5">Peak Weighted Similarity</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                          {activeEvaluatedEarth.compatibleSeasons.map((s) => (
                            <tr key={s.seasonIndex} className="hover:bg-slate-50">
                              <td className="px-3 py-2 font-semibold text-slate-900">
                                Season #{s.seasonIndex}
                              </td>
                              <td className="px-3 py-2 text-slate-700">{s.seasonLabel}</td>
                              <td className="px-3 py-2 text-violet-700 font-semibold">
                                {s.seasonSpanDays} days
                              </td>
                              <td className="px-3 py-2 text-slate-700">
                                {s.bestBlock.earthWindowLabel} (D{s.bestBlock.earthStartDay}–D
                                {s.bestBlock.earthEndDay})
                              </td>
                              <td className="px-3 py-2 text-slate-600">
                                {s.bestBlock.daysMeetingTolerance} / {s.bestBlock.durationDays} (
                                {s.bestBlock.toleranceCoveragePct.toFixed(0)}%)
                              </td>
                              <td className="px-3 py-2 font-bold text-violet-700">
                                {s.bestBlock.weightedSimilarityPct.toFixed(1)}%
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* TAB 2: 365-Day Time Series & Optimal Continuous Windows */}
            {detailTab === 'timeseries' && (
              <div className="space-y-6">
                <DiurnalCycleChart
                  windowMatch={activeEvaluatedEarth.bestWindow}
                  earthRegion={activeEvaluatedEarth.region}
                  targetSite={activeSite}
                  compatibleSeasons={activeEvaluatedEarth.compatibleSeasons}
                  dynamicVariables={dynamicVariables}
                />

                <div className="space-y-2">
                  <h3 className="text-sm font-semibold text-slate-900">
                    Top Continuous {durationDays}-Day Test Windows Across the 365-Day Earth Calendar
                  </h3>
                  <div className="overflow-x-auto rounded-lg border border-slate-200">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-slate-200 bg-slate-50 font-mono text-[11px] text-slate-600">
                        <tr>
                          <th className="px-3 py-2.5">Rank</th>
                          <th className="px-3 py-2.5">Earth Start (365d)</th>
                          <th className="px-3 py-2.5">Earth End (365d)</th>
                          <th className="px-3 py-2.5">Simulated Target Window</th>
                          <th className="px-3 py-2.5">Weighted Similarity</th>
                          <th className="px-3 py-2.5">Min Variable</th>
                          <th className="px-3 py-2.5">Days On Threshold</th>
                          <th className="px-3 py-2.5">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                        {activeEvaluatedEarth.topWindows.map((w, idx) => (
                          <tr key={`${w.earthStartDay}-${idx}`} className="hover:bg-slate-50">
                            <td className="px-3 py-2 font-semibold text-slate-900">#{idx + 1}</td>
                            <td className="px-3 py-2 text-slate-700">
                              {dayOfYearToLabel(w.earthStartDay)} (D{w.earthStartDay})
                            </td>
                            <td className="px-3 py-2 text-slate-700">
                              {dayOfYearToLabel(w.earthEndDay)} (D{w.earthEndDay})
                            </td>
                            <td className="px-3 py-2 text-slate-600">
                              Day {w.targetStartDay} – Day {w.targetEndDay} ({bodyInfo.cycleDays}d)
                            </td>
                            <td className="px-3 py-2 font-semibold text-slate-900">
                              {w.weightedSimilarityPct.toFixed(1)}%
                            </td>
                            <td className="px-3 py-2 text-slate-700">
                              {w.minVariableSimilarityPct.toFixed(1)}%
                            </td>
                            <td className="px-3 py-2 text-slate-700">
                              {w.daysMeetingTolerance} / {w.durationDays} (
                              {w.toleranceCoveragePct.toFixed(0)}%)
                            </td>
                            <td className="px-3 py-2">
                              <span
                                className={
                                  w.passesAllThresholds
                                    ? 'font-semibold text-violet-700'
                                    : 'font-semibold text-[#c84336]'
                                }
                              >
                                {w.passesAllThresholds ? '● Meets' : '▲ Below'}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 3: Full Comparative Simulation Matrix */}
            {detailTab === 'table' && (
              <div className="overflow-x-auto rounded-lg border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 font-mono text-[11px] text-slate-600">
                    <tr>
                      <th className="px-3 py-2.5">Category</th>
                      <th className="px-3 py-2.5">Evaluated Variable</th>
                      <th className="px-3 py-2.5">Type / Calendar</th>
                      <th className="px-3 py-2.5">
                        Earth Value ({activeEvaluatedEarth.bestWindow.earthWindowLabel})
                      </th>
                      <th className="px-3 py-2.5">
                        Target Value (Day {activeEvaluatedEarth.bestWindow.targetStartDay}–
                        {activeEvaluatedEarth.bestWindow.targetEndDay})
                      </th>
                      <th className="px-3 py-2.5">Difference |Δ|</th>
                      <th className="px-3 py-2.5">Threshold / Weight</th>
                      <th className="px-3 py-2.5">Similarity sᵢ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 tabular-nums">
                    {activeEvaluatedEarth.bestWindow.variableEvaluations.map((ev) => (
                      <tr
                        key={ev.key}
                        className={ev.enabled ? 'hover:bg-slate-50' : 'bg-slate-50/40 opacity-55'}
                      >
                        <td className="px-3 py-2.5 capitalize text-slate-600">{ev.category}</td>
                        <td className="px-3 py-2.5 font-semibold text-slate-900">{ev.label}</td>
                        <td className="px-3 py-2.5 font-mono text-[11px] text-slate-500">
                          {ev.isDynamic ? `Dynamic (${bodyInfo.cycleDays}d vs 365d)` : 'Static'}
                        </td>
                        <td className="px-3 py-2.5 font-mono text-slate-800">
                          {ev.earthValue} {ev.unit}
                        </td>
                        <td className="px-3 py-2.5 font-mono text-slate-800">
                          {ev.targetValue} {ev.unit}
                        </td>
                        <td className="px-3 py-2.5 font-mono text-slate-600">
                          {ev.absDelta} {ev.unit}
                        </td>
                        <td className="px-3 py-2.5 font-mono text-slate-600">
                          {ev.enabled
                            ? `${ev.minThresholdPct}% (w=${ev.weightNormalized.toFixed(2)})`
                            : 'Disabled'}
                        </td>
                        <td className="px-3 py-2.5 font-mono font-bold">
                          <span
                            className={
                              !ev.enabled
                                ? 'text-slate-400'
                                : ev.passesThreshold
                                  ? 'text-violet-700'
                                  : 'text-[#c84336]'
                            }
                          >
                            {!ev.enabled ? '○ ' : ev.passesThreshold ? '● ' : '▲ '}
                            {ev.similarityPct.toFixed(1)}%
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* TAB 4: SHA-256 Traceability, Provenance, Physical Limits & Formulation */}
            {detailTab === 'traceability' && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {/* Provenance & Audit Hashes */}
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-3">
                    <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                      <ShieldCheck className="h-4 w-4 text-violet-600" />
                      NASA Data Provenance &amp; Audit SHA-256
                    </div>
                    <div className="rounded border border-slate-200 bg-white p-2.5 font-mono text-[11px] text-slate-700 break-all">
                      <div className="text-[10px] uppercase text-slate-400 mb-0.5">
                        Session Evaluation Hash
                      </div>
                      {datasetSha256}
                    </div>

                    {activeEvaluatedEarth.region.traceability && (
                      <div className="space-y-2 text-xs text-slate-700">
                        <div>
                          <span className="font-semibold text-slate-900">Earth Sources: </span>
                          {activeEvaluatedEarth.region.traceability.earthSources.join(' · ')}
                        </div>
                        <div>
                          <span className="font-semibold text-slate-900">Planetary Sources: </span>
                          {(
                            activeSite.planetarySources ??
                            activeEvaluatedEarth.region.traceability.planetarySources
                          ).join(' · ')}
                        </div>
                        <div className="font-mono text-[11px] text-slate-500">
                          Resolution: {activeEvaluatedEarth.region.traceability.resolution} ·{' '}
                          {activeEvaluatedEarth.region.traceability.coverage}
                        </div>

                        {/* External DB Per-Dataset SHA-256 Hashes & Official URLs */}
                        {activeEvaluatedEarth.region.traceability.sha256Hashes && (
                          <div className="rounded border border-slate-200 bg-white p-2.5 space-y-1">
                            <div className="font-mono text-[10px] font-semibold uppercase text-slate-500">
                              Dataset Component Hashes
                            </div>
                            {Object.entries(
                              activeEvaluatedEarth.region.traceability.sha256Hashes,
                            ).map(([name, hash]) => (
                              <div
                                key={name}
                                className="flex items-center justify-between gap-2 font-mono text-[10px]"
                              >
                                <span className="font-semibold text-slate-700">{name}:</span>
                                <span className="truncate text-slate-500">{hash}</span>
                              </div>
                            ))}
                          </div>
                        )}

                        {activeEvaluatedEarth.region.traceability.officialUrls && (
                          <div className="flex flex-wrap gap-2 pt-1">
                            {Object.entries(
                              activeEvaluatedEarth.region.traceability.officialUrls,
                            ).map(([label, href]) => (
                              <a
                                key={label}
                                href={href}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 rounded border border-violet-200 bg-white px-2 py-0.5 font-mono text-[10px] font-medium text-violet-700 hover:bg-violet-50"
                              >
                                {label}
                                <ExternalLink className="h-2.5 w-2.5" />
                              </a>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Formulation & Physical Analogy Breakpoints */}
                  <div className="space-y-4">
                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-2">
                      <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                        <SlidersHorizontal className="h-4 w-4 text-violet-600" />
                        Weighted Similarity &amp; Sliding-Window Formulation
                      </div>
                      <div className="rounded border border-slate-200 bg-white p-3 font-mono text-[11px] text-slate-700 space-y-1">
                        <div>sᵢ = max(0, 100 · (1 − |Δᵢ| / Rᵢ))</div>
                        <div>Δ_azimuth = min(|θ_earth − θ_target|, 360 − |θ_earth − θ_target|)</div>
                        <div>S_global = Σ (wᵢ_norm · sᵢ) , Σ wᵢ_norm = 1</div>
                      </div>
                      <p className="text-xs leading-relaxed text-slate-600">
                        Dynamic variables are evaluated daily across continuous {durationDays}-day
                        blocks in the 365-day Earth year and verified against your{' '}
                        {windowTolerancePct}% window-day tolerance.
                      </p>
                    </div>

                    <div className="rounded-lg border border-[#fa8072]/50 bg-[#fa8072]/10 p-4 space-y-2">
                      <div className="flex items-center gap-2 text-xs font-semibold text-[#9c3024]">
                        <AlertTriangle className="h-4 w-4 text-[#c84336]" />
                        Warnings: Where the Physical Analogy Breaks
                      </div>
                      <ul className="list-disc space-y-1.5 pl-4 text-xs text-slate-700">
                        {(
                          activeEvaluatedEarth.region.traceability?.limitations ?? [
                            'Earth 1.0 g gravity exceeds Moon (0.165 g) and Mars (0.379 g).',
                            'Atmospheric pressure and radiation shielding differ from orbital target conditions.',
                          ]
                        ).map((lim, idx) => (
                          <li key={idx}>{lim}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </section>
        )}
      </main>
    </div>
  );
};
