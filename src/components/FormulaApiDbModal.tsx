import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  Database,
  Download,
  Link2,
  RotateCcw,
  Server,
  Upload,
  X,
} from 'lucide-react';
import {
  CelestialBodyId,
  EvaluatedEarthRegion,
  PLANETARY_OVERVIEWS,
  PlanetarySite,
  VariableControlsMap,
  VariableDefinition,
} from '../data/analocsDatabase';
import { DatabaseConnectionStatus } from '../services/terraAnalogConnector';

interface FormulaApiDbModalProps {
  isOpen: boolean;
  onClose: () => void;
  body: CelestialBodyId;
  activeSite: PlanetarySite;
  activeVariables: VariableDefinition[];
  controls: VariableControlsMap;
  targetStartDay: number;
  durationDays: number;
  windowTolerancePct: number;
  selectedEarth: EvaluatedEarthRegion | null;
  dbStatus: DatabaseConnectionStatus;
  onConnectUrl: (url: string, apiKey?: string) => Promise<void>;
  onOpenImporter: () => void;
  onExportStandaloneBundle?: () => void;
  onRestoreBuiltin: () => void;
}

export const FormulaApiDbModal: React.FC<FormulaApiDbModalProps> = ({
  isOpen,
  onClose,
  body,
  activeSite,
  activeVariables,
  controls,
  targetStartDay,
  durationDays,
  windowTolerancePct,
  selectedEarth,
  dbStatus,
  onConnectUrl,
  onOpenImporter,
  onExportStandaloneBundle,
  onRestoreBuiltin,
}) => {
  const defaultDatasetUrl = `${import.meta.env.BASE_URL}${import.meta.env.PROD ? 'datos_4d.json.gz' : 'datos_4d.json'}`;
  const [endpointUrl, setEndpointUrl] = useState(dbStatus.endpointUrl ?? defaultDatasetUrl);
  const [apiKey, setApiKey] = useState('');
  const [connecting, setConnecting] = useState(false);
  const [connectError, setConnectError] = useState<string | null>(null);
  const [connectOk, setConnectOk] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const apiContractJson = useMemo(() => {
    const contract = {
      engine: 'analocs / TerraAnalogEngine 4D',
      connection_status: dbStatus,
      official_calendars: {
        moon: { days: PLANETARY_OVERVIEWS.moon.cycleDays, type: 'Synodic cycle (1-30)' },
        mars: { days: PLANETARY_OVERVIEWS.mars.cycleDays, type: 'Orbital Martian year (1-687)' },
        earth: { days: 365, type: 'Terrestrial annual cycle (Jan 1 - Dec 31)' },
      },
      configured_mission: {
        body,
        target_id: activeSite.id,
        target_name: activeSite.name,
        target_start_day: targetStartDay,
        duration_days: durationDays,
        window_tolerance_pct: windowTolerancePct,
        weights_and_thresholds: activeVariables.map((v) => ({
          key: v.key,
          category: v.category,
          unit: v.unit,
          enabled: controls[v.key]?.enabled ?? true,
          weight: controls[v.key]?.weight ?? v.defaultWeight,
          min_threshold_pct: controls[v.key]?.minThreshold ?? v.defaultMinThreshold,
        })),
      },
      best_earth_window_365d: selectedEarth
        ? {
            id: selectedEarth.region.id,
            name: selectedEarth.region.name,
            country: selectedEarth.region.country,
            is_direct_analog: selectedEarth.isDirectAnalog,
            global_similarity_pct: selectedEarth.bestWindow.weightedSimilarityPct,
            min_variable_similarity_pct: selectedEarth.bestWindow.minVariableSimilarityPct,
            best_window_label: selectedEarth.bestWindow.earthWindowLabel,
            longest_season_days: selectedEarth.longestSeasonDays,
            compatible_seasons_count: selectedEarth.compatibleSeasons.length,
            passes_all_thresholds: selectedEarth.bestWindow.passesAllThresholds,
          }
        : null,
      scalable_variable_schema: {
        active_body: body,
        variable_count: activeVariables.length,
        keys: activeVariables.map((v) => v.key),
        js_api: 'window.TerraAnalogEngine.registerVariable({ key, name, unit, maxScale, group })',
      },
    };
    return JSON.stringify(contract, null, 2);
  }, [
    dbStatus,
    body,
    activeSite.id,
    activeSite.name,
    targetStartDay,
    durationDays,
    windowTolerancePct,
    activeVariables,
    controls,
    selectedEarth,
  ]);

  if (!isOpen) return null;

  const handleConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    setConnectError(null);
    setConnectOk(null);
    setConnecting(true);
    try {
      await onConnectUrl(endpointUrl, apiKey || undefined);
      setConnectOk(`Synchronized schema & analog records from ${endpointUrl}`);
    } catch (err) {
      setConnectError(err instanceof Error ? err.message : 'Unable to connect to endpoint.');
    } finally {
      setConnecting(false);
    }
  };

  const handleCopyJson = async () => {
    try {
      await navigator.clipboard.writeText(apiContractJson);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="formula-db-modal-title"
    >
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <Database className="h-5 w-5 text-violet-600" />
            <div>
              <h2 id="formula-db-modal-title" className="text-base font-bold text-slate-900">
                Real NASA DB Connection, 3-Calendar Math &amp; API Contract
              </h2>
              <p className="font-mono text-xs text-slate-500 tabular-nums">
                Status: {dbStatus.label} · {dbStatus.moonCount} Moon · {dbStatus.marsCount} Mars ·{' '}
                {dbStatus.earthCount} Earth (365d)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
            aria-label="Close DB and API dialog"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          {/* 1. Real Database Connection Panel */}
          <section className="rounded-lg border border-slate-200 bg-slate-50/70 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Link2 className="h-4 w-4 text-violet-600" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                  Real Database Connector (datos_4d.json / REST API)
                </h3>
              </div>
              <span
                className={`rounded px-2 py-0.5 font-mono text-[11px] font-semibold ${
                  dbStatus.mode === 'builtin'
                    ? 'bg-slate-200 text-slate-700'
                    : 'bg-violet-100 text-violet-800'
                }`}
              >
                {dbStatus.mode.toUpperCase()}
              </span>
            </div>

            <form onSubmit={handleConnect} className="grid grid-cols-1 gap-2 sm:grid-cols-[1.5fr_1fr_auto]">
              <input
                type="text"
                value={endpointUrl}
                onChange={(e) => setEndpointUrl(e.target.value)}
                placeholder="https://api.example.org/datos_4d.json or /datos_4d.json"
                aria-label="Database JSON or API URL"
                className="rounded-md border border-slate-300 bg-white px-3 py-1.5 font-mono text-xs text-slate-900 focus:border-violet-600 focus:outline-none"
              />
              <input
                type="password"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder="Optional Bearer / API Key"
                aria-label="Optional API Key"
                className="rounded-md border border-slate-300 bg-white px-3 py-1.5 font-mono text-xs text-slate-900 focus:border-violet-600 focus:outline-none"
              />
              <button
                type="submit"
                disabled={connecting || !endpointUrl.trim()}
                className="rounded-md bg-violet-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-violet-700 disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                {connecting ? 'Connecting...' : 'Connect Endpoint'}
              </button>
            </form>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              {onExportStandaloneBundle && (
                <button
                  type="button"
                  onClick={() => {
                    onExportStandaloneBundle();
                    setConnectError(null);
                    setConnectOk(
                      'Downloaded standalone datos_4d.json. Upload it alongside dist/ to GoDaddy public_html/ for zero-login hosting.',
                    );
                  }}
                  className="inline-flex items-center gap-1.5 rounded border border-violet-300 bg-violet-50 px-3 py-1 font-semibold text-violet-900 hover:bg-violet-100 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5 text-violet-600" />
                  Export Standalone datos_4d.json (GoDaddy)
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenImporter();
                }}
                className="inline-flex items-center gap-1.5 rounded border border-slate-300 bg-white px-3 py-1 font-medium text-slate-800 hover:bg-slate-100 cursor-pointer"
              >
                <Upload className="h-3.5 w-3.5 text-violet-600" />
                Batch Import CSV / JSON
              </button>
              <button
                type="button"
                onClick={() => {
                  onRestoreBuiltin();
                  setConnectError(null);
                  setConnectOk('Restored built-in NASA-calibrated reference catalog.');
                }}
                className="inline-flex items-center gap-1.5 rounded border border-slate-300 bg-white px-3 py-1 font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Restore Built-In Catalog
              </button>
            </div>

            <div className="rounded border border-slate-200 bg-white p-2.5 text-[11px] text-slate-600 space-y-1">
              <div className="flex items-center gap-1.5 font-mono font-semibold text-slate-800">
                <Server className="h-3.5 w-3.5 text-violet-600" />
                Independent GoDaddy / Static / External API Deployment (Zero Account Dependency)
              </div>
              <p>
                Run <code className="font-mono text-slate-800">npm run build</code>, place your exported{' '}
                <code className="font-mono text-slate-800">datos_4d.json</code> inside{' '}
                <code className="font-mono text-slate-800">public_html/</code> (alongside{' '}
                <code className="font-mono text-slate-800">.htaccess</code> and{' '}
                <code className="font-mono text-slate-800">dist/*</code>), or set{' '}
                <code className="font-mono text-slate-800">VITE_TERRA_DB_URL</code> to any independent public REST/JSON endpoint.
              </p>
            </div>

            {connectError && (
              <div className="flex items-start gap-2 rounded border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-600" />
                <span>{connectError}</span>
              </div>
            )}
            {connectOk && (
              <div className="flex items-start gap-2 rounded border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                <span>{connectOk}</span>
              </div>
            )}
          </section>

          {/* 2. Mathematical & Calendar Coupling Spec */}
          <section className="rounded-lg border border-slate-200 bg-white p-4 space-y-2.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
              3-Calendar Coupling &amp; 4D Sliding-Window Mathematics
            </h3>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 font-mono text-[11px]">
              <div className="rounded border border-slate-200 bg-slate-50 p-2.5">
                <div className="font-semibold text-slate-900">Moon: 30-Day Synodic</div>
                <div className="text-slate-600">Epoch 2028-01-01 · Day 1..30</div>
              </div>
              <div className="rounded border border-slate-200 bg-slate-50 p-2.5">
                <div className="font-semibold text-slate-900">Mars: 687-Day Orbital</div>
                <div className="text-slate-600">Epoch 2027-11-12 · Sol &amp; Ls°</div>
              </div>
              <div className="rounded border border-slate-200 bg-slate-50 p-2.5">
                <div className="font-semibold text-slate-900">Earth: 365-Day Circular</div>
                <div className="text-slate-600">Continuous Dec→Jan season wrap</div>
              </div>
            </div>
            <div className="rounded border border-slate-200 bg-slate-50 p-3 font-mono text-[11px] text-slate-700 space-y-1">
              <div>sᵢ(t) = max(0, 100 · (1 − |Δᵢ(t)| / Rᵢ))</div>
              <div>S_window(d₀) = Σ (wᵢ_norm · sᵢ) ,  passes_day(d) ⇔ ∀ enabled dyn v: sᵥ(d) ≥ minThresholdᵥ</div>
              <div>Season valid(d₀) ⇔ ∀ enabled static &amp; mean var ≥ minThreshold ∧ (daysMeeting / D) ≥ tolerance%</div>
            </div>
          </section>

          {/* 3. Live JSON Contract & Programmatic Engine API */}
          <section className="space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <Code2 className="h-4 w-4 text-[#007B83]" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                  Live API JSON Contract &amp; window.TerraAnalogEngine
                </h3>
              </div>
              <button
                type="button"
                onClick={handleCopyJson}
                className="inline-flex items-center gap-1.5 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                    Copied JSON
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Copy JSON Contract
                  </>
                )}
              </button>
            </div>
            <pre className="max-h-64 overflow-auto rounded-lg border border-slate-800 bg-slate-950 p-3.5 font-mono text-[11px] leading-relaxed text-violet-100">
              {apiContractJson}
            </pre>
          </section>
        </div>
      </div>
    </div>
  );
};
