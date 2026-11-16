import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileUp,
  RotateCcw,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import {
  EarthAnalogRegion,
  ImportedDatasetSummary,
  PlanetarySite,
  VariableControlsMap,
  VariableDefinition,
} from '../data/analocsDatabase';
import {
  StandaloneDatasetAnalysis,
  analyzeAndMergeLocalFiles,
  analyzeLocalPayload,
  buildCustomVariableFromColumn,
} from '../services/standaloneDatasetTools';

interface DatasetImporterModalProps {
  isOpen: boolean;
  onClose: () => void;
  planetaryCount: number;
  earthCount: number;
  onApplyImport: (
    mode: 'replace' | 'append',
    summary: ImportedDatasetSummary,
    extraVariables?: VariableDefinition[],
    recommendedControls?: VariableControlsMap,
  ) => void;
  onResetDefaults: () => void;
  onExportStandaloneBundle?: () => void;
}

const SAMPLE_CSV_EARTH = `id,name,subRegion,country,continent,geologicalCategory,lat,lon,elevationM,slopeDeg,azimuthDeg,rmsRoughnessM,albedo,solarFluxWm2,minTempK,sio2Pct,feoPct,tio2Pct,al2o3Pct,fieldNotes
earth-custom-1,Bardenas Reales Badlands,Navarra,Spain,Europe,Hyper-Arid & Evaporite,42.19,-1.52,380,6.2,175,1.18,0.29,215,274,48.4,7.9,0.58,13.2,Semi-arid clay and gypsum badlands for rover navigation.`;

export const DatasetImporterModal: React.FC<DatasetImporterModalProps> = ({
  isOpen,
  onClose,
  planetaryCount,
  earthCount,
  onApplyImport,
  onResetDefaults,
  onExportStandaloneBundle,
}) => {
  const [rawText, setRawText] = useState('');
  const [targetType, setTargetType] = useState<'auto' | 'planetary' | 'earth'>('auto');
  const [importMode, setImportMode] = useState<'append' | 'replace'>('replace');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<StandaloneDatasetAnalysis | null>(null);
  const [checkedExtraCols, setCheckedExtraCols] = useState<Record<string, boolean>>({});
  const [isParsing, setIsParsing] = useState(false);

  if (!isOpen) return null;

  const populateExtraDefaults = (res: StandaloneDatasetAnalysis) => {
    const defaults: Record<string, boolean> = {};
    res.unmappedNumericColumns.forEach((col) => {
      defaults[col.suggestedKey] = true;
    });
    setCheckedExtraCols(defaults);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files ? Array.from(e.target.files) : [];
    if (fileList.length === 0) return;

    setErrorMsg(null);
    setIsParsing(true);
    try {
      if (fileList.length === 1) {
        const content = await fileList[0].text();
        setRawText(content.slice(0, 60000));
        const res = analyzeLocalPayload(content, fileList[0].name, targetType);
        setAnalysis(res);
        populateExtraDefaults(res);
      } else {
        setRawText('');
        const res = await analyzeAndMergeLocalFiles(fileList, targetType);
        setAnalysis(res);
        populateExtraDefaults(res);
      }
    } catch (err) {
      setAnalysis(null);
      setErrorMsg(err instanceof Error ? err.message : 'Unable to parse selected file(s).');
    } finally {
      setIsParsing(false);
    }
  };

  const handleValidate = () => {
    setErrorMsg(null);
    try {
      const res = analyzeLocalPayload(rawText, 'pasted_payload', targetType);
      setAnalysis(res);
      populateExtraDefaults(res);
    } catch (err) {
      setAnalysis(null);
      setErrorMsg(err instanceof Error ? err.message : 'Invalid CSV, TSV, or JSON structure.');
    }
  };

  const handleCommit = (applyOptimalWeights: boolean) => {
    try {
      const activeAnalysis =
        analysis ?? analyzeLocalPayload(rawText, 'pasted_payload', targetType);
      const extraVars = activeAnalysis.unmappedNumericColumns
        .filter((c) => checkedExtraCols[c.suggestedKey])
        .map(buildCustomVariableFromColumn);

      onApplyImport(
        importMode,
        activeAnalysis.summary,
        extraVars,
        applyOptimalWeights ? activeAnalysis.recommendedControls : undefined,
      );
      setRawText('');
      setAnalysis(null);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Invalid dataset.');
    }
  };

  const downloadTemplate = (kind: 'earth' | 'planetary') => {
    const earthSample: Partial<EarthAnalogRegion>[] = [
      {
        id: 'earth-template-1',
        name: 'El Pinacate Volcanic Field',
        subRegion: 'Sonora',
        country: 'Mexico',
        continent: 'Latin America',
        geologicalCategory: 'Volcanic & Basaltic',
        lat: 31.77,
        lon: -113.5,
        elevationM: 1165.1,
      },
    ];
    const planetarySample: Partial<PlanetarySite>[] = [
      {
        id: 'moon-template-1',
        body: 'moon',
        name: 'Shackleton Connecting Ridge',
        region: 'South Pole',
        lat: -89.45,
        lon: -140.0,
        elevationM: 1834.5,
      },
    ];
    const content =
      kind === 'earth' ? SAMPLE_CSV_EARTH : JSON.stringify(planetarySample, null, 2);
    const blob = new Blob([content], {
      type: kind === 'earth' ? 'text/csv;charset=utf-8;' : 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download =
      kind === 'earth' ? 'analocs_earth_template.csv' : 'analocs_planetary_template.json';
    a.click();
    URL.revokeObjectURL(url);
    void earthSample;
  };

  const canCommit = Boolean(analysis) || Boolean(rawText.trim());

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="importer-title"
    >
      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div>
            <h2 id="importer-title" className="text-base font-bold text-slate-900">
              Standalone Dataset Importer &amp; GoDaddy Bundle Builder
            </h2>
            <p className="font-mono text-xs text-slate-500 tabular-nums">
              Active Store: {planetaryCount} Planetary Sites · {earthCount} Earth Regions (365d) · Zero external login required
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
            aria-label="Close importer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {/* Controls */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Dataset Target Schema
              </label>
              <div className="flex rounded-md border border-slate-200 bg-slate-100 p-0.5">
                {(['auto', 'planetary', 'earth'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTargetType(t)}
                    className={`flex-1 rounded py-1 text-xs font-medium capitalize cursor-pointer ${
                      targetType === t
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {t === 'auto' ? 'Auto-Detect' : t === 'planetary' ? 'Moon / Mars' : 'Earth 365d'}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Import Behavior
              </label>
              <div className="flex rounded-md border border-slate-200 bg-slate-100 p-0.5">
                {(['replace', 'append'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setImportMode(m)}
                    className={`flex-1 rounded py-1 text-xs font-medium capitalize cursor-pointer ${
                      importMode === m
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {m === 'replace' ? 'Replace Active Catalog' : 'Append Records'}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Multi-File Upload Dropzone */}
          <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-5 text-center transition-colors hover:border-violet-500 hover:bg-violet-50/40">
            <FileUp className="h-5 w-5 text-violet-600" />
            <div className="text-xs font-semibold text-slate-800">
              {isParsing
                ? 'Analyzing & merging selected files…'
                : 'Select one or multiple .csv / .tsv / .json files (including complete datos_4d.json bundles)'}
            </div>
            <div className="font-mono text-[11px] text-slate-500">
              Auto-maps Spanish &amp; English spreadsheet columns, merges multi-table files, and calibrates optimal weights
            </div>
            <input
              type="file"
              multiple
              accept=".csv,.tsv,.txt,.json,text/csv,text/tab-separated-values,application/json"
              onChange={(e) => void handleFileChange(e)}
              className="sr-only"
            />
          </label>

          {/* Paste area */}
          <div>
            <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="raw-dataset-input" className="text-xs font-semibold text-slate-700">
                Or Paste CSV / JSON Payload
              </label>
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setRawText(SAMPLE_CSV_EARTH);
                    setErrorMsg(null);
                    setAnalysis(null);
                  }}
                  className="font-medium text-violet-600 hover:underline cursor-pointer"
                >
                  Load Example CSV
                </button>
                <button
                  type="button"
                  onClick={() => downloadTemplate('earth')}
                  className="font-medium text-slate-600 hover:underline cursor-pointer"
                >
                  Earth CSV Template
                </button>
                <button
                  type="button"
                  onClick={() => downloadTemplate('planetary')}
                  className="font-medium text-slate-600 hover:underline cursor-pointer"
                >
                  Planetary JSON Template
                </button>
              </div>
            </div>
            <textarea
              id="raw-dataset-input"
              rows={5}
              value={rawText}
              onChange={(e) => {
                setRawText(e.target.value);
                setAnalysis(null);
              }}
              placeholder="Paste CSV/TSV rows, JSON array, or complete datos_4d.json object here..."
              className="w-full rounded-md border border-slate-300 bg-white p-3 font-mono text-xs text-slate-800 focus:border-violet-600 focus:outline-none"
            />
          </div>

          {errorMsg && (
            <div className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-800">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <span>{errorMsg}</span>
            </div>
          )}

          {analysis && (
            <div className="space-y-3 rounded-lg border border-emerald-200 bg-emerald-50/60 p-3.5 text-xs">
              <div className="flex items-start gap-2 text-emerald-950">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                <div>
                  <div className="font-semibold">{analysis.summary.notes}</div>
                  <div className="font-mono text-[11px] text-emerald-800 tabular-nums">
                    {analysis.formatLabel} · Planetary: {analysis.summary.planetarySites.length} · Earth:{' '}
                    {analysis.summary.earthRegions.length} · ~{analysis.estimatedEvalMs} ms/scan
                  </div>
                </div>
              </div>

              {analysis.scannedFiles && analysis.scannedFiles.length > 0 && (
                <div className="rounded border border-emerald-200/80 bg-white p-2 space-y-1 max-h-28 overflow-y-auto">
                  {analysis.scannedFiles.map((f, idx) => (
                    <div
                      key={`${f.fileName}-${idx}`}
                      className="flex items-center justify-between font-mono text-[10px]"
                    >
                      <span className="truncate font-semibold text-slate-800">{f.fileName}</span>
                      <span
                        className={
                          f.status === 'parsed' ? 'text-emerald-700' : 'text-slate-500'
                        }
                      >
                        {f.status === 'parsed'
                          ? `+${f.planetaryCount}P / +${f.earthCount}E`
                          : f.detail}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {analysis.mappedVariables.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {analysis.mappedVariables.map((mv, idx) => (
                    <span
                      key={`${mv.varKey}-${mv.sourceCol}-${idx}`}
                      className="rounded border border-slate-200 bg-white px-2 py-0.5 font-mono text-[10px] text-slate-700"
                    >
                      {mv.sourceCol} → <strong className="text-violet-700">{mv.varKey}</strong>
                    </span>
                  ))}
                </div>
              )}

              {analysis.unmappedNumericColumns.length > 0 && (
                <div className="rounded border border-violet-200 bg-white p-2.5 space-y-1.5">
                  <div className="font-semibold text-violet-950">
                    Detected Extra Numeric Columns ({analysis.unmappedNumericColumns.length})
                  </div>
                  {analysis.unmappedNumericColumns.map((col) => (
                    <label
                      key={col.suggestedKey}
                      className="flex items-center justify-between gap-2 text-[11px] cursor-pointer"
                    >
                      <span className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={Boolean(checkedExtraCols[col.suggestedKey])}
                          onChange={() =>
                            setCheckedExtraCols((prev) => ({
                              ...prev,
                              [col.suggestedKey]: !prev[col.suggestedKey],
                            }))
                          }
                          className="h-3.5 w-3.5 accent-violet-600 cursor-pointer"
                        />
                        <span className="font-semibold text-slate-900">{col.sourceCol}</span>
                      </span>
                      <span className="font-mono text-[10px] text-slate-500">
                        [{col.minVal.toFixed(2)} .. {col.maxVal.toFixed(2)}] · R={col.suggestedRange}
                      </span>
                    </label>
                  ))}
                </div>
              )}

              {analysis.weightRecommendations.length > 0 && (
                <div className="rounded border border-slate-200 bg-white p-2.5 space-y-1">
                  <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-slate-600">
                    Top Suggested Optimal Weights (Coverage &amp; σ/R)
                  </div>
                  <div className="flex flex-wrap gap-2 font-mono text-[10px] text-slate-700">
                    {analysis.weightRecommendations.slice(0, 6).map((r) => (
                      <span
                        key={r.key}
                        className="rounded bg-slate-50 px-2 py-0.5 border border-slate-200"
                        title={r.rationale}
                      >
                        {r.label}: <strong className="text-violet-700">w={r.suggestedWeight.toFixed(2)}</strong> ({r.suggestedMinThreshold}%)
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3.5">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onResetDefaults();
                setRawText('');
                setAnalysis(null);
                setErrorMsg(null);
                onClose();
              }}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Restore Built-In
            </button>
            {onExportStandaloneBundle && (
              <button
                type="button"
                onClick={onExportStandaloneBundle}
                className="inline-flex items-center gap-1.5 rounded-md border border-violet-300 bg-violet-50 px-3 py-1.5 text-xs font-semibold text-violet-900 hover:bg-violet-100 cursor-pointer"
                title="Download current active catalog as a standalone datos_4d.json file for GoDaddy hosting"
              >
                <Download className="h-3.5 w-3.5 text-violet-600" />
                Export datos_4d.json (GoDaddy)
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleValidate}
              disabled={!rawText.trim()}
              className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
            >
              Validate Text
            </button>
            <button
              type="button"
              onClick={() => handleCommit(false)}
              disabled={!canCommit}
              className="rounded-md border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-900 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
            >
              Apply Dataset
            </button>
            <button
              type="button"
              onClick={() => handleCommit(true)}
              disabled={!canCommit}
              className="inline-flex items-center gap-1.5 rounded-md bg-violet-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-violet-700 disabled:opacity-40 cursor-pointer"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              Apply + Optimal Weights
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
