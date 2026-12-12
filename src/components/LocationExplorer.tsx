import React, { useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, LayoutGrid, List, MapPin, Search } from 'lucide-react';
import {
  CelestialBodyId,
  PLANETARY_OVERVIEWS,
  PlanetarySite,
} from '../data/analocsDatabase';
import { PlanetaryViewport } from '../three/PlanetaryViewport';

interface LocationExplorerProps {
  body: CelestialBodyId;
  sites: PlanetarySite[];
  selectedSiteId: string;
  onSelectSite: (siteId: string) => void;
  onBackToBodies: () => void;
  onProceedToDashboard: () => void;
}

type LocationViewMode = 'compact' | 'detailed';
type LocationSortMode = 'default' | 'name' | 'latitude';
type TerrainGroupFilter = 'all' | 'polar' | 'volcanic' | 'basin';

function classifySiteGroup(site: PlanetarySite): Exclude<TerrainGroupFilter, 'all'> {
  const haystack = `${site.name} ${site.region} ${site.missionTag}`.toLowerCase();
  if (Math.abs(site.lat) >= 60 || /polar|ice|arcadia|utopia|shackleton|malapert|mouton|gerlache/.test(haystack)) {
    return 'polar';
  }
  if (/volcan|mare|dome|rille|olympus|elysium|syrtis|aristarchus|marius|skylight|tranquillitatis/.test(haystack)) {
    return 'volcanic';
  }
  return 'basin';
}

export const LocationExplorer: React.FC<LocationExplorerProps> = ({
  body,
  sites,
  selectedSiteId,
  onSelectSite,
  onBackToBodies,
  onProceedToDashboard,
}) => {
  const [hoveredSiteId, setHoveredSiteId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [groupFilter, setGroupFilter] = useState<TerrainGroupFilter>('all');
  const [viewMode, setViewMode] = useState<LocationViewMode>('compact');
  const [sortMode, setSortMode] = useState<LocationSortMode>('default');

  const bodyInfo = PLANETARY_OVERVIEWS[body];
  const bodySites = useMemo(() => sites.filter((s) => s.body === body), [sites, body]);
  const activeSite = bodySites.find((s) => s.id === selectedSiteId) ?? bodySites[0];
  const hoveredSite = hoveredSiteId ? bodySites.find((s) => s.id === hoveredSiteId) : null;

  const filteredSites = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = bodySites.filter((site) => {
      if (groupFilter !== 'all' && classifySiteGroup(site) !== groupFilter) {
        return false;
      }
      if (!q) return true;
      return (
        site.name.toLowerCase().includes(q) ||
        site.region.toLowerCase().includes(q) ||
        site.missionTag.toLowerCase().includes(q) ||
        site.coordinatesLabel.toLowerCase().includes(q)
      );
    });

    if (sortMode === 'name') {
      return [...list].sort((a, b) => a.name.localeCompare(b.name));
    }
    if (sortMode === 'latitude') {
      return [...list].sort((a, b) => b.lat - a.lat);
    }
    return list;
  }, [bodySites, groupFilter, searchQuery, sortMode]);

  const filterTabs: { id: TerrainGroupFilter; label: string }[] =
    body === 'moon'
      ? [
          { id: 'all', label: 'All' },
          { id: 'polar', label: 'Polar' },
          { id: 'volcanic', label: 'Mare & Volcanic' },
          { id: 'basin', label: 'Highlands & Basins' },
        ]
      : [
          { id: 'all', label: 'All' },
          { id: 'polar', label: 'Ice & Plains' },
          { id: 'volcanic', label: 'Volcanic' },
          { id: 'basin', label: 'Deltas & Canyons' },
        ];

  if (!activeSite) return null;

  return (
    <div className="flex h-[calc(100vh-57px)] w-full flex-col overflow-hidden bg-[#02040a] lg:flex-row">
      {/* Left 3D Stage — Planet & Rotation Axis Centered in Unobstructed Area */}
      <div className="relative flex-1 min-h-[320px] h-full bg-[#02040a]">
        <PlanetaryViewport
          body={body}
          mode="explorer"
          sites={filteredSites.length > 0 ? filteredSites : bodySites}
          selectedSiteId={activeSite.id}
          hoveredSiteId={hoveredSiteId}
          onSelectSite={onSelectSite}
          onHoverSite={setHoveredSiteId}
          pinStyle="diamond"
          pinSize="sm"
          pinLabelMode="name"
        />

        {/* Minimal Top Navigation */}
        <div className="pointer-events-none absolute top-4 left-4 right-4 flex flex-wrap items-center justify-between gap-3">
          <div className="pointer-events-auto flex items-center gap-3 rounded-lg border border-slate-700/80 bg-[#0B1120]/95 px-3.5 py-2 text-slate-100">
            <button
              type="button"
              onClick={onBackToBodies}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-300 hover:text-white cursor-pointer whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              All Bodies
            </button>
            <span className="text-slate-600" aria-hidden="true">
              |
            </span>
            <div className="flex items-center gap-2 text-xs">
              <span className="font-semibold text-white">{bodyInfo.name}</span>
              <span className="text-slate-400" aria-hidden="true">
                ·
              </span>
              <span className="font-mono text-slate-300 tabular-nums">
                {bodyInfo.cycleDays}d Cycle · {bodySites.length} Locations
              </span>
            </div>
          </div>
        </div>

        {/* Subtle Hover Pin Tooltip (Coordinates Only) */}
        {hoveredSite && hoveredSite.id !== activeSite.id && (
          <div className="pointer-events-none absolute top-18 left-4 rounded-lg border border-slate-700 bg-[#0B1120]/95 px-3 py-2 text-xs text-slate-200">
            <div className="font-semibold text-violet-300">{hoveredSite.name}</div>
            <div className="font-mono text-[11px] text-slate-400 tabular-nums">
              {hoveredSite.coordinatesLabel}
            </div>
          </div>
        )}

      </div>

      {/* Right Docked Location Selector & Physical Telemetry Panel (Vertically Scrollable) */}
      <aside className="flex w-full shrink-0 flex-col border-t border-slate-200 bg-white text-slate-900 max-h-[50vh] lg:max-h-full lg:h-full lg:w-[420px] xl:w-[450px] lg:border-t-0 lg:border-l">
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* Header + View Mode & Sort Controls */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Surface Locations ({filteredSites.length}/{bodySites.length})
              </h2>

              <div className="flex items-center gap-1.5">
                <select
                  aria-label="Sort locations"
                  value={sortMode}
                  onChange={(e) => setSortMode(e.target.value as LocationSortMode)}
                  className="rounded border border-slate-200 bg-slate-50 px-2 py-1 font-mono text-[11px] text-slate-700 focus:border-violet-600 focus:outline-none cursor-pointer"
                >
                  <option value="default">Default Order</option>
                  <option value="name">Name A–Z</option>
                  <option value="latitude">North → South</option>
                </select>

                <div
                  className="inline-flex rounded border border-slate-200 bg-slate-50 p-0.5"
                  role="group"
                  aria-label="Location display density"
                >
                  <button
                    type="button"
                    title="Compact coordinates list"
                    onClick={() => setViewMode('compact')}
                    className={`rounded p-1 transition-colors cursor-pointer ${
                      viewMode === 'compact'
                        ? 'bg-white text-violet-600 shadow-xs'
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <List className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Detailed site cards"
                    onClick={() => setViewMode('detailed')}
                    className={`rounded p-1 transition-colors cursor-pointer ${
                      viewMode === 'detailed'
                        ? 'bg-white text-violet-600 shadow-xs'
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <LayoutGrid className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>

            {/* Search Input */}
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter by site, region, mission, or coords..."
                className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pr-3 pl-8 text-xs text-slate-800 placeholder:text-slate-400 focus:border-violet-600 focus:bg-white focus:outline-none"
              />
            </div>

            {/* Terrain / Mission Category Tabs */}
            <div className="flex flex-wrap gap-1 border-b border-slate-200 pb-2.5">
              {filterTabs.map((tab) => {
                const isActive = groupFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setGroupFilter(tab.id)}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      isActive
                        ? 'bg-violet-600 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {/* Selectable Surface Locations List (Coordinates Only — No Slope) */}
            <div className="max-h-[280px] space-y-1.5 overflow-y-auto pr-1">
              {filteredSites.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-200 px-3 py-4 text-center text-xs text-slate-500">
                  No preset locations match your filter.
                </div>
              ) : (
                filteredSites.map((site) => {
                  const isSelected = site.id === activeSite.id;
                  return (
                    <button
                      key={site.id}
                      type="button"
                      onClick={() => onSelectSite(site.id)}
                      onMouseEnter={() => setHoveredSiteId(site.id)}
                      onMouseLeave={() => setHoveredSiteId(null)}
                      className={`flex w-full items-start gap-2.5 rounded-lg border px-3 py-2 text-left transition-colors cursor-pointer ${
                        isSelected
                          ? 'border-violet-600 bg-violet-50/70 text-slate-900'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      <MapPin
                        className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                          isSelected ? 'text-[#1A73E8]' : 'text-slate-400'
                        }`}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-semibold text-slate-900">{site.name}</div>
                        <div className="mt-0.5 font-mono text-[11px] text-slate-500 tabular-nums">
                          {site.coordinatesLabel}
                        </div>
                        {viewMode === 'detailed' && (
                          <div className="mt-1 flex flex-wrap items-center justify-between gap-1 border-t border-slate-200/70 pt-1 text-[11px] text-slate-600">
                            <span className="truncate">{site.region}</span>
                            <span className="font-mono text-[10px] font-medium text-violet-700 shrink-0">
                              {site.missionTag}
                            </span>
                          </div>
                        )}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Active Location Physical & Topographic Preview (No Chemical Composition) */}
          <div className="space-y-3 border-t border-slate-200 pt-4">
            <div className="space-y-1">
              <h3 className="text-sm font-bold text-slate-900">{activeSite.name}</h3>
              <div className="flex flex-wrap items-center gap-1.5 font-mono text-xs text-violet-700 tabular-nums">
                <span>{activeSite.coordinatesLabel}</span>
                <span className="text-slate-400" aria-hidden="true">
                  ·
                </span>
                <span className="text-slate-600">
                  Elev: {activeSite.elevationM.toFixed(1)} m / Slope:{' '}
                  {activeSite.metrics.slopeDeg.toFixed(2)}°
                </span>
              </div>
              <p className="text-xs text-slate-600">
                {activeSite.region} · {activeSite.missionTag}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2.5 font-mono text-xs tabular-nums">
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                <div className="text-[11px] text-slate-500">RMS Roughness</div>
                <div className="mt-0.5 font-semibold text-slate-900">
                  {activeSite.metrics.rmsRoughnessM.toFixed(3)} m
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                <div className="text-[11px] text-slate-500">Azimuth</div>
                <div className="mt-0.5 font-semibold text-slate-900">
                  {activeSite.metrics.azimuthDeg.toFixed(0)}°
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                <div className="text-[11px] text-slate-500">Albedo</div>
                <div className="mt-0.5 font-semibold text-slate-900">
                  {activeSite.metrics.albedo.toFixed(3)}
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                <div className="text-[11px] text-slate-500">Solar Flux</div>
                <div className="mt-0.5 font-semibold text-slate-900">
                  {activeSite.metrics.solarFluxWm2.toFixed(1)} W/m²
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Pinned Bottom Action Bar */}
        <div className="shrink-0 border-t border-slate-200 bg-slate-50 p-4">
          <button
            type="button"
            onClick={onProceedToDashboard}
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-violet-600 px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-violet-700 cursor-pointer whitespace-nowrap"
          >
            <span>Open Comparative Dashboard</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </aside>
    </div>
  );
};
