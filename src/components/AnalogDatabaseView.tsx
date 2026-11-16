import React, { useMemo, useState } from 'react';
import { ArrowRight, Search, Upload } from 'lucide-react';
import {
  CelestialBodyId,
  EarthAnalogRegion,
  PlanetarySite,
} from '../data/analocsDatabase';

interface AnalogDatabaseViewProps {
  planetarySites: PlanetarySite[];
  earthRegions: EarthAnalogRegion[];
  onInspectPlanetarySite: (body: CelestialBodyId, siteId: string) => void;
  onOpenImporter: () => void;
}

function formatMetric(value: number | undefined, decimals: number): string {
  return typeof value === 'number' && Number.isFinite(value) ? value.toFixed(decimals) : 'N/A';
}

export const AnalogDatabaseView: React.FC<AnalogDatabaseViewProps> = ({
  planetarySites,
  earthRegions,
  onInspectPlanetarySite,
  onOpenImporter,
}) => {
  const [tableMode, setTableMode] = useState<'planetary' | 'earth'>('planetary');
  const [bodyFilter, setBodyFilter] = useState<'all' | CelestialBodyId>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const filteredPlanetary = useMemo(() => {
    return planetarySites.filter((s) => {
      if (bodyFilter !== 'all' && s.body !== bodyFilter) return false;
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      return (
        s.name.toLowerCase().includes(q) ||
        s.region.toLowerCase().includes(q) ||
        s.missionTag.toLowerCase().includes(q)
      );
    });
  }, [planetarySites, bodyFilter, searchQuery]);

  const filteredEarth = useMemo(() => {
    return earthRegions.filter((r) => {
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      return (
        r.name.toLowerCase().includes(q) ||
        r.country.toLowerCase().includes(q) ||
        r.continent.toLowerCase().includes(q) ||
        r.geologicalCategory.toLowerCase().includes(q)
      );
    });
  }, [earthRegions, searchQuery]);

  return (
    <main className="mx-auto w-full max-w-[1360px] space-y-6 px-6 py-8">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 md:flex-row md:items-end md:justify-between">
        <div className="space-y-1">
          <p className="font-mono text-xs font-medium uppercase tracking-wider text-violet-700">
            Reference Catalog &amp; Imported Records
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Planetary &amp; Terrestrial Analog Database
          </h1>
          <p className="text-sm text-slate-600">
            Inspect available source variables across Moon (30d), Mars (687d), and Earth (365d)
            cataloged regions.
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenImporter}
          className="inline-flex items-center gap-2 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer whitespace-nowrap shrink-0"
        >
          <Upload className="h-3.5 w-3.5 text-violet-600" />
          Import CSV / JSON Dataset
        </button>
      </div>

      {/* Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setTableMode('planetary')}
            className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              tableMode === 'planetary'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Planetary Sites ({planetarySites.length})
          </button>
          <button
            type="button"
            onClick={() => setTableMode('earth')}
            className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              tableMode === 'earth'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Terrestrial Analogs ({earthRegions.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {tableMode === 'planetary' && (
            <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-100 p-1">
              {(['all', 'moon', 'mars'] as const).map((b) => (
                <button
                  key={b}
                  type="button"
                  onClick={() => setBodyFilter(b)}
                  className={`rounded px-2.5 py-1 text-xs font-medium capitalize cursor-pointer ${
                    bodyFilter === b
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {b === 'all' ? 'All Bodies' : b}
                </button>
              ))}
            </div>
          )}

          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter by site, region, country..."
              className="w-60 rounded-md border border-slate-300 bg-white py-1.5 pr-3 pl-8 text-xs text-slate-900 focus:border-violet-600 focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Planetary Sites Table */}
      {tableMode === 'planetary' ? (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 font-mono text-[11px] text-slate-600">
              <tr>
                <th className="px-3 py-3">Body</th>
                <th className="px-3 py-3">Landing Site</th>
                <th className="px-3 py-3">Coordinates</th>
                <th className="px-3 py-3">Elev (m)</th>
                <th className="px-3 py-3">Slope (°)</th>
                <th className="px-3 py-3">RMS (m)</th>
                <th className="px-3 py-3">Solar (W/m²)</th>
                <th className="px-3 py-3">Min T (K)</th>
                <th className="px-3 py-3">SiO₂ / FeO / TiO₂ / Al₂O₃ (%)</th>
                <th className="px-3 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
              {filteredPlanetary.map((s) => (
                <tr key={s.id} className="hover:bg-slate-50">
                  <td className="px-3 py-2.5 font-sans font-semibold uppercase text-slate-700">
                    {s.body}
                  </td>
                  <td className="px-3 py-2.5 font-sans">
                    <div className="font-semibold text-slate-900">{s.name}</div>
                    <div className="text-[11px] text-slate-500">
                      {s.region} · {s.missionTag}
                    </div>
                  </td>
                  <td className="px-3 py-2.5 text-slate-600">{s.coordinatesLabel}</td>
                  <td className="px-3 py-2.5 text-slate-700">{formatMetric(s.elevationM, 1)}</td>
                  <td className="px-3 py-2.5 text-slate-700">{formatMetric(s.metrics.slopeDeg, 2)}</td>
                  <td className="px-3 py-2.5 text-slate-700">
                    {formatMetric(s.metrics.rmsRoughnessM, 3)}
                  </td>
                  <td className="px-3 py-2.5 text-slate-700">{formatMetric(s.metrics.solarFluxWm2, 1)}</td>
                  <td className="px-3 py-2.5 text-slate-700">{formatMetric(s.metrics.minTempK, 1)}</td>
                  <td className="px-3 py-2.5 text-slate-600">
                    {formatMetric(s.metrics.sio2Pct, 1)} / {formatMetric(s.metrics.feoPct, 1)} /{' '}
                    {formatMetric(s.metrics.tio2Pct, 2)} / {formatMetric(s.metrics.al2o3Pct, 1)}
                  </td>
                  <td className="px-3 py-2.5 text-right font-sans">
                    <button
                      type="button"
                      onClick={() => onInspectPlanetarySite(s.body, s.id)}
                      className="inline-flex items-center gap-1 rounded bg-violet-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-violet-700 cursor-pointer whitespace-nowrap"
                    >
                      Analyze
                      <ArrowRight className="h-3 w-3" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 font-mono text-[11px] text-slate-600">
              <tr>
                <th className="px-3 py-3">Terrestrial Analog Region</th>
                <th className="px-3 py-3">Continent / Category</th>
                <th className="px-3 py-3">Coordinates</th>
                <th className="px-3 py-3">SRTM (m)</th>
                <th className="px-3 py-3">Slope (°)</th>
                <th className="px-3 py-3">Albedo</th>
                <th className="px-3 py-3">Mean Solar (W/m²)</th>
                <th className="px-3 py-3">Annual Min T (K)</th>
                <th className="px-3 py-3">SiO₂ / FeO / TiO₂ / Al₂O₃ (%)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
              {filteredEarth.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50">
                  <td className="px-3 py-2.5 font-sans">
                    <div className="font-semibold text-slate-900">{r.name}</div>
                    <div className="text-[11px] text-slate-500">
                      {r.subRegion}, {r.country}
                    </div>
                  </td>
                  <td className="px-3 py-2.5 font-sans text-slate-600">
                    <div>{r.continent}</div>
                    <div className="text-[11px] text-slate-500">{r.geologicalCategory}</div>
                  </td>
                  <td className="px-3 py-2.5 text-slate-600">{r.coordinatesLabel}</td>
                  <td className="px-3 py-2.5 text-slate-700">{formatMetric(r.elevationM, 1)}</td>
                  <td className="px-3 py-2.5 text-slate-700">{formatMetric(r.metrics.slopeDeg, 2)}</td>
                  <td className="px-3 py-2.5 text-slate-700">{formatMetric(r.metrics.albedo, 3)}</td>
                  <td className="px-3 py-2.5 text-slate-700">{formatMetric(r.metrics.solarFluxWm2, 1)}</td>
                  <td className="px-3 py-2.5 text-slate-700">{formatMetric(r.metrics.minTempK, 1)}</td>
                  <td className="px-3 py-2.5 text-slate-600">
                    {formatMetric(r.metrics.sio2Pct, 1)} / {formatMetric(r.metrics.feoPct, 1)} /{' '}
                    {formatMetric(r.metrics.tio2Pct, 2)} / {formatMetric(r.metrics.al2o3Pct, 1)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
};
