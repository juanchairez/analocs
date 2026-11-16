import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CelestialBodyId,
  DEFAULT_EARTH_REGIONS,
  DEFAULT_PLANETARY_SITES,
  EarthAnalogRegion,
  EvaluatedEarthRegion,
  ImportedDatasetSummary,
  PLANETARY_OVERVIEWS,
  PlanetarySite,
  VariableControlsMap,
  VariableDefinition,
  computeSha256Hex,
  createDefaultVariableControls,
  getPlanetaryTimeInfo,
  getVariablesForBody,
} from './data/analocsDatabase';
import { downloadStandaloneDatos4dJson } from './services/standaloneDatasetTools';
import {
  DatabaseConnectionStatus,
  autoConnectDatabase,
  connectDatabaseFromUrl,
  installTerraAnalogEngine,
} from './services/terraAnalogConnector';
import { DatasetImporterModal } from './components/DatasetImporterModal';
import { FormulaApiDbModal } from './components/FormulaApiDbModal';

const AnalogDatabaseView = lazy(() =>
  import('./components/AnalogDatabaseView').then((module) => ({
    default: module.AnalogDatabaseView,
  })),
);
const ComparativeDashboard = lazy(() =>
  import('./components/ComparativeDashboard').then((module) => ({
    default: module.ComparativeDashboard,
  })),
);
const LandingSelector = lazy(() =>
  import('./components/LandingSelector').then((module) => ({
    default: module.LandingSelector,
  })),
);
const LocationExplorer = lazy(() =>
  import('./components/LocationExplorer').then((module) => ({
    default: module.LocationExplorer,
  })),
);

type AppStage = 'select-body' | 'explore-body' | 'dashboard' | 'database';

export default function App() {
  const [stage, setStage] = useState<AppStage>('select-body');
  const [selectedBody, setSelectedBody] = useState<CelestialBodyId>('moon');
  const [planetarySites, setPlanetarySites] = useState<PlanetarySite[]>(DEFAULT_PLANETARY_SITES);
  const [earthRegions, setEarthRegions] = useState<EarthAnalogRegion[]>(DEFAULT_EARTH_REGIONS);

  const [customVariables, setCustomVariables] = useState<VariableDefinition[]>([]);
  const [moonSchemaOverride, setMoonSchemaOverride] = useState<VariableDefinition[] | undefined>(
    undefined,
  );
  const [marsSchemaOverride, setMarsSchemaOverride] = useState<VariableDefinition[] | undefined>(
    undefined,
  );

  const [selectedSiteId, setSelectedSiteId] = useState<string>(DEFAULT_PLANETARY_SITES[0].id);
  const [controls, setControls] = useState<VariableControlsMap>(() =>
    createDefaultVariableControls(),
  );
  const [arrivalDate, setArrivalDate] = useState<string>('2028-07-15');
  const [targetStartDay, setTargetStartDay] = useState<number>(() =>
    getPlanetaryTimeInfo('2028-07-15', 'moon').destDay,
  );
  const [durationDays, setDurationDays] = useState<number>(14);
  const [windowTolerancePct, setWindowTolerancePct] = useState<number>(80);

  const [importerOpen, setImporterOpen] = useState<boolean>(false);
  const [formulaModalOpen, setFormulaModalOpen] = useState<boolean>(false);
  const [modalSelectedEarth, setModalSelectedEarth] = useState<EvaluatedEarthRegion | null>(null);
  const [datasetSha256, setDatasetSha256] = useState<string>('computing...');
  const [databaseLoading, setDatabaseLoading] = useState<boolean>(true);
  const [databaseLoadWarning, setDatabaseLoadWarning] = useState<string | null>(null);
  const [dbStatus, setDbStatus] = useState<DatabaseConnectionStatus>(() => ({
    mode: 'builtin',
    label: 'Built-in reference catalog',
    moonCount: DEFAULT_PLANETARY_SITES.filter((s) => s.body === 'moon').length,
    marsCount: DEFAULT_PLANETARY_SITES.filter((s) => s.body === 'mars').length,
    earthCount: DEFAULT_EARTH_REGIONS.length,
  }));

  const activeVariables = useMemo(
    () =>
      getVariablesForBody(
        selectedBody,
        customVariables,
        selectedBody === 'moon' ? moonSchemaOverride : marsSchemaOverride,
      ),
    [selectedBody, customVariables, moonSchemaOverride, marsSchemaOverride],
  );

  const applyImportedSummary = useCallback(
    (
      mode: 'replace' | 'append',
      summary: ImportedDatasetSummary,
      nextDbStatus?: DatabaseConnectionStatus,
    ) => {
      if (summary.moonVariables) {
        setMoonSchemaOverride(summary.moonVariables);
      }
      if (summary.marsVariables) {
        setMarsSchemaOverride(summary.marsVariables);
      }

      const schemaExtras = [
        ...(summary.moonVariables ?? []),
        ...(summary.marsVariables ?? []),
      ];
      if (schemaExtras.length > 0) {
        setControls((prev) => ({
          ...createDefaultVariableControls(schemaExtras),
          ...prev,
        }));
      }

      if (summary.planetarySites.length > 0) {
        setPlanetarySites((prev) => {
          const next =
            mode === 'replace' ? summary.planetarySites : [...prev, ...summary.planetarySites];
          const matchingBodySite = next.find((s) => s.body === selectedBody) ?? next[0];
          if (matchingBodySite) {
            setSelectedBody(matchingBodySite.body);
            setSelectedSiteId(matchingBodySite.id);
          }
          return next;
        });
      }
      if (summary.earthRegions.length > 0) {
        setEarthRegions((prev) =>
          mode === 'replace' ? summary.earthRegions : [...prev, ...summary.earthRegions],
        );
      }

      if (nextDbStatus) {
        setDbStatus(nextDbStatus);
      } else {
        const nextMoonCount =
          summary.planetarySites.length > 0 && mode === 'replace'
            ? summary.planetarySites.filter((s) => s.body === 'moon').length
            : planetarySites.filter((s) => s.body === 'moon').length +
              summary.planetarySites.filter((s) => s.body === 'moon').length;
        const nextMarsCount =
          summary.planetarySites.length > 0 && mode === 'replace'
            ? summary.planetarySites.filter((s) => s.body === 'mars').length
            : planetarySites.filter((s) => s.body === 'mars').length +
              summary.planetarySites.filter((s) => s.body === 'mars').length;
        const nextEarthCount =
          summary.earthRegions.length > 0 && mode === 'replace'
            ? summary.earthRegions.length
            : earthRegions.length + summary.earthRegions.length;

        setDbStatus({
          mode: 'custom-upload',
          label: `Uploaded Dataset (${nextEarthCount} Earth sites)`,
          moonCount: nextMoonCount,
          marsCount: nextMarsCount,
          earthCount: nextEarthCount,
          lastSyncedAt: new Date().toISOString(),
        });
      }
    },
    [selectedBody, planetarySites, earthRegions],
  );

  // Auto-discover standalone database (./datos_4d.json, /datos_4d.json, window.TERRA_ANALOG_DB, or VITE_TERRA_DB_URL) on boot
  useEffect(() => {
    let active = true;
    autoConnectDatabase()
      .then((res) => {
        if (!active) return;
        if (!res?.summary) {
          setDatabaseLoadWarning(
            'NASA dataset not found; using the built-in reference catalog.',
          );
          return;
        }
        applyImportedSummary('replace', res.summary, res.status);
      })
      .catch((error: unknown) => {
        if (!active) return;
        setDatabaseLoadWarning(
          error instanceof Error ? error.message : 'Unable to load the NASA dataset.',
        );
      })
      .finally(() => {
        if (active) setDatabaseLoading(false);
      });
    return () => {
      active = false;
    };
    // Run once at startup
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleConnectDbUrl = useCallback(
    async (url: string, apiKey?: string): Promise<DatabaseConnectionStatus> => {
      const { summary, metadata } = await connectDatabaseFromUrl(url, apiKey);
      const moonCount = summary.planetarySites.filter((s) => s.body === 'moon').length;
      const marsCount = summary.planetarySites.filter((s) => s.body === 'mars').length;
      const nextStatus: DatabaseConnectionStatus = {
        mode: url.startsWith('http') ? 'real-api' : 'real-json',
        label: `Connected: ${url} (${summary.earthRegions.length} Earth sites)`,
        endpointUrl: url,
        moonCount: moonCount || planetarySites.filter((s) => s.body === 'moon').length,
        marsCount: marsCount || planetarySites.filter((s) => s.body === 'mars').length,
        earthCount: summary.earthRegions.length || earthRegions.length,
        lastSyncedAt: new Date().toISOString(),
        metadata,
      };
      applyImportedSummary('replace', summary, nextStatus);
      setDatabaseLoadWarning(null);
      return nextStatus;
    },
    [applyImportedSummary, planetarySites, earthRegions],
  );

  const handleRegisterCustomVariable = useCallback((def: VariableDefinition) => {
    setCustomVariables((prev) => {
      const filtered = prev.filter((v) => v.key !== def.key);
      return [...filtered, def];
    });
    setControls((prev) => ({
      ...prev,
      [def.key]: {
        enabled: def.defaultEnabled !== false,
        weight: def.defaultWeight,
        minThreshold: def.defaultMinThreshold,
      },
    }));
  }, []);

  const handleExportStandaloneBundle = useCallback(() => {
    downloadStandaloneDatos4dJson({
      planetarySites,
      earthRegions,
      moonVariables: getVariablesForBody('moon', customVariables, moonSchemaOverride),
      marsVariables: getVariablesForBody('mars', customVariables, marsSchemaOverride),
      controls,
    });
  }, [
    planetarySites,
    earthRegions,
    customVariables,
    moonSchemaOverride,
    marsSchemaOverride,
    controls,
  ]);

  // Expose scalable programmatic window.TerraAnalogEngine API
  const stateRef = useRef({
    selectedBody,
    selectedSiteId,
    targetStartDay,
    durationDays,
    windowTolerancePct,
    controls,
    planetarySites,
    earthRegions,
    customVariables,
    moonSchemaOverride,
    marsSchemaOverride,
    dbStatus,
  });
  stateRef.current = {
    selectedBody,
    selectedSiteId,
    targetStartDay,
    durationDays,
    windowTolerancePct,
    controls,
    planetarySites,
    earthRegions,
    customVariables,
    moonSchemaOverride,
    marsSchemaOverride,
    dbStatus,
  };

  useEffect(() => {
    return installTerraAnalogEngine({
      getState: () => stateRef.current,
      onRegisterVariable: handleRegisterCustomVariable,
      onLoadFromUrl: handleConnectDbUrl,
    });
  }, [handleRegisterCustomVariable, handleConnectDbUrl]);

  // Recompute real Web Crypto SHA-256 traceability hash whenever dataset or configuration shifts
  useEffect(() => {
    let cancelled = false;
    const payload = JSON.stringify({
      planetaryIds: planetarySites.map((s) => s.id),
      earthIds: earthRegions.slice(0, 100).map((r) => r.id),
      earthCount: earthRegions.length,
      selectedBody,
      selectedSiteId,
      arrivalDate,
      targetStartDay,
      durationDays,
      windowTolerancePct,
      controls,
    });
    computeSha256Hex(payload).then((hex) => {
      if (!cancelled) setDatasetSha256(hex);
    });
    return () => {
      cancelled = true;
    };
  }, [
    planetarySites,
    earthRegions,
    selectedBody,
    selectedSiteId,
    arrivalDate,
    targetStartDay,
    durationDays,
    windowTolerancePct,
    controls,
  ]);

  const handleSelectBody = (body: CelestialBodyId) => {
    setSelectedBody(body);
    const firstSite = planetarySites.find((s) => s.body === body) ?? planetarySites[0];
    if (firstSite) setSelectedSiteId(firstSite.id);
    setTargetStartDay(getPlanetaryTimeInfo(arrivalDate, body).destDay);
    setStage('explore-body');
  };

  const handleSwitchBodyInDashboard = (body: CelestialBodyId) => {
    setSelectedBody(body);
    const firstSite = planetarySites.find((s) => s.body === body);
    if (firstSite) setSelectedSiteId(firstSite.id);
    setTargetStartDay(getPlanetaryTimeInfo(arrivalDate, body).destDay);
  };

  const handleResetDefaults = () => {
    setPlanetarySites(DEFAULT_PLANETARY_SITES);
    setEarthRegions(DEFAULT_EARTH_REGIONS);
    setMoonSchemaOverride(undefined);
    setMarsSchemaOverride(undefined);
    setCustomVariables([]);
    setControls(createDefaultVariableControls());
    setSelectedBody('moon');
    setSelectedSiteId(DEFAULT_PLANETARY_SITES[0].id);
    setDbStatus({
      mode: 'builtin',
      label: 'Built-in reference catalog',
      moonCount: DEFAULT_PLANETARY_SITES.filter((s) => s.body === 'moon').length,
      marsCount: DEFAULT_PLANETARY_SITES.filter((s) => s.body === 'mars').length,
      earthCount: DEFAULT_EARTH_REGIONS.length,
    });
  };

  const handleResetControls = () => {
    setControls(createDefaultVariableControls(customVariables));
  };

  const handleExportBrief = (
    evaluated: EvaluatedEarthRegion[],
    selectedEarth: EvaluatedEarthRegion,
  ) => {
    const activeSite = planetarySites.find((s) => s.id === selectedSiteId) ?? planetarySites[0];
    const brief = {
      application: 'analocs / TerraAnalog 4D',
      exportedAt: new Date().toISOString(),
      databaseConnection: dbStatus,
      traceabilitySha256: datasetSha256,
      destination: PLANETARY_OVERVIEWS[selectedBody].name,
      targetSite: activeSite,
      activeSchema: activeVariables.map((v) => v.key),
      missionWindow: {
        arrivalDate,
        planetaryTime: getPlanetaryTimeInfo(arrivalDate, selectedBody, targetStartDay),
        targetStartDay,
        durationDays,
        windowTolerancePct,
      },
      variableControls: controls,
      selectedEarthAnalog: {
        region: selectedEarth.region.name,
        country: selectedEarth.region.country,
        coordinates: selectedEarth.region.coordinatesLabel,
        isDirectAnalog: selectedEarth.isDirectAnalog,
        longestSeasonDays: selectedEarth.longestSeasonDays,
        compatibleSeasons: selectedEarth.compatibleSeasons.map((s) => ({
          seasonIndex: s.seasonIndex,
          seasonLabel: s.seasonLabel,
          seasonSpanDays: s.seasonSpanDays,
          bestBlock: s.bestBlock.earthWindowLabel,
          peakScorePct: s.bestBlock.weightedSimilarityPct,
        })),
        bestWindow: selectedEarth.bestWindow,
      },
      topRankedEarthRegions: evaluated.slice(0, 15).map((r) => ({
        name: r.region.name,
        country: r.region.country,
        isDirectAnalog: r.isDirectAnalog,
        status: r.status,
        longestSeasonDays: r.longestSeasonDays,
        bestWindow: r.bestWindow.earthWindowLabel,
        weightedSimilarityPct: r.bestWindow.weightedSimilarityPct,
        minVariableSimilarityPct: r.bestWindow.minVariableSimilarityPct,
      })),
    };
    const blob = new Blob([JSON.stringify(brief, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `analocs_brief_${activeSite.id}_${selectedEarth.region.id}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const activeDashboardSite =
    planetarySites.find((s) => s.id === selectedSiteId) ??
    planetarySites.find((s) => s.body === selectedBody) ??
    planetarySites[0];
  const dataSourceLabel = databaseLoading
    ? 'Loading NASA dataset…'
    : databaseLoadWarning
      ? 'NASA export unavailable · built-in catalog'
      : dbStatus.mode === 'builtin'
        ? 'Built-in reference catalog'
        : `${dbStatus.moonCount} Moon · ${dbStatus.marsCount} Mars · ${dbStatus.earthCount} Earth`;

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-40 flex h-[57px] items-center justify-between gap-8 border-b border-slate-200 bg-white px-6">
        {/* Zone 1: Single text element wordmark */}
        <button
          type="button"
          onClick={() => setStage('select-body')}
          className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
        >
          analocs
        </button>

        {/* Zone 2: 4 clean single-line text navigation links */}
        <nav className="hidden md:flex items-center gap-6 text-xs font-medium text-slate-600">
          <button
            type="button"
            onClick={() => setStage('select-body')}
            className={`transition-colors hover:text-slate-900 whitespace-nowrap shrink-0 cursor-pointer ${
              stage === 'select-body' ? 'font-semibold text-violet-700 underline underline-offset-8' : ''
            }`}
          >
            Planetary View
          </button>
          <button
            type="button"
            onClick={() => setStage('explore-body')}
            className={`transition-colors hover:text-slate-900 whitespace-nowrap shrink-0 cursor-pointer ${
              stage === 'explore-body' ? 'font-semibold text-violet-700 underline underline-offset-8' : ''
            }`}
          >
            3D Locations
          </button>
          <button
            type="button"
            onClick={() => setStage('dashboard')}
            className={`transition-colors hover:text-slate-900 whitespace-nowrap shrink-0 cursor-pointer ${
              stage === 'dashboard' ? 'font-semibold text-violet-700 underline underline-offset-8' : ''
            }`}
          >
            Comparative Dashboard
          </button>
          <button
            type="button"
            onClick={() => setStage('database')}
            className={`transition-colors hover:text-slate-900 whitespace-nowrap shrink-0 cursor-pointer ${
              stage === 'database' ? 'font-semibold text-violet-700 underline underline-offset-8' : ''
            }`}
          >
            Analog Database
          </button>
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="flex items-center gap-2 shrink-0">
          <div
            role="status"
            aria-live="polite"
            aria-label={dataSourceLabel}
            title={databaseLoadWarning ?? dbStatus.label}
            className="inline-flex max-w-[190px] items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2 py-1.5 text-[10px] font-medium text-slate-600 sm:max-w-[240px] sm:px-2.5"
          >
            <span
              aria-hidden="true"
              className={`h-2 w-2 shrink-0 rounded-full ${
                databaseLoading
                  ? 'animate-pulse bg-amber-400'
                  : databaseLoadWarning
                    ? 'bg-amber-500'
                    : dbStatus.mode === 'builtin'
                      ? 'bg-slate-400'
                      : 'bg-emerald-500'
              }`}
            />
            <span className="hidden truncate sm:inline">{dataSourceLabel}</span>
          </div>
          <button
            type="button"
            onClick={() => setImporterOpen(true)}
            className="rounded-md bg-slate-900 px-4 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Import Dataset
          </button>
        </div>
      </header>

      {/* Active Application Stage */}
      <Suspense
        fallback={
          <div role="status" className="mx-auto max-w-[1280px] px-6 py-8 text-sm text-slate-500">
            Loading analysis view…
          </div>
        }
      >
        {stage === 'select-body' && (
          <LandingSelector
            planetarySites={planetarySites}
            onSelectBody={handleSelectBody}
          />
        )}

        {stage === 'explore-body' && (
          <LocationExplorer
            body={selectedBody}
            sites={planetarySites}
            selectedSiteId={selectedSiteId}
            onSelectSite={(id) => setSelectedSiteId(id)}
            onBackToBodies={() => setStage('select-body')}
            onProceedToDashboard={() => setStage('dashboard')}
          />
        )}

        {stage === 'dashboard' && (
          <ComparativeDashboard
            body={selectedBody}
            planetarySites={planetarySites}
            earthRegions={earthRegions}
            activeVariables={activeVariables}
            selectedSiteId={selectedSiteId}
            onSelectSite={(id) => setSelectedSiteId(id)}
            onSwitchBody={handleSwitchBodyInDashboard}
            onBackTo3DExplorer={() => setStage('explore-body')}
            controls={controls}
            onChangeControls={setControls}
            onResetControls={handleResetControls}
            onRegisterCustomVariable={handleRegisterCustomVariable}
            arrivalDate={arrivalDate}
            onChangeArrivalDate={setArrivalDate}
            targetStartDay={targetStartDay}
            onChangeTargetStartDay={setTargetStartDay}
            durationDays={durationDays}
            onChangeDurationDays={setDurationDays}
            windowTolerancePct={windowTolerancePct}
            onChangeWindowTolerancePct={setWindowTolerancePct}
            datasetSha256={datasetSha256}
            dbStatus={dbStatus}
            onOpenImporter={() => setImporterOpen(true)}
            onOpenFormulaDbModal={(selEarth) => {
              setModalSelectedEarth(selEarth);
              setFormulaModalOpen(true);
            }}
            onExportBrief={handleExportBrief}
          />
        )}

        {stage === 'database' && (
          <AnalogDatabaseView
            planetarySites={planetarySites}
            earthRegions={earthRegions}
            onInspectPlanetarySite={(body, id) => {
              setSelectedBody(body);
              setSelectedSiteId(id);
              setTargetStartDay(getPlanetaryTimeInfo(arrivalDate, body).destDay);
              setStage('dashboard');
            }}
            onOpenImporter={() => setImporterOpen(true)}
          />
        )}
      </Suspense>

      {/* Standalone Multi-File CSV / JSON / datos_4d.json Dataset Importer Modal */}
      <DatasetImporterModal
        isOpen={importerOpen}
        onClose={() => setImporterOpen(false)}
        planetaryCount={planetarySites.length}
        earthCount={earthRegions.length}
        onApplyImport={(mode, summary, extraVars, recommendedControls) => {
          extraVars?.forEach((v) => handleRegisterCustomVariable(v));
          applyImportedSummary(mode, summary);
          setDatabaseLoadWarning(null);
          if (recommendedControls) {
            setControls((prev) => ({
              ...prev,
              ...recommendedControls,
            }));
          }
          if (stage === 'select-body') {
            setStage('dashboard');
          }
        }}
        onResetDefaults={handleResetDefaults}
        onExportStandaloneBundle={handleExportStandaloneBundle}
      />

      {/* DB Connection, GoDaddy Standalone Export, 3-Calendar Math & Live API Contract Modal */}
      {activeDashboardSite && (
        <FormulaApiDbModal
          isOpen={formulaModalOpen}
          onClose={() => setFormulaModalOpen(false)}
          body={selectedBody}
          activeSite={activeDashboardSite}
          activeVariables={activeVariables}
          controls={controls}
          targetStartDay={targetStartDay}
          durationDays={durationDays}
          windowTolerancePct={windowTolerancePct}
          selectedEarth={modalSelectedEarth}
          dbStatus={dbStatus}
          onConnectUrl={async (url, key) => {
            await handleConnectDbUrl(url, key);
          }}
          onOpenImporter={() => setImporterOpen(true)}
          onExportStandaloneBundle={handleExportStandaloneBundle}
          onRestoreBuiltin={handleResetDefaults}
        />
      )}
    </div>
  );
}
