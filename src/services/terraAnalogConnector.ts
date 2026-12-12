import {
  CelestialBodyId,
  EarthAnalogRegion,
  EvaluatedEarthRegion,
  ImportedDatasetSummary,
  PLANETARY_OVERVIEWS,
  PlanetarySite,
  VariableCategory,
  VariableControlsMap,
  VariableDefinition,
  evaluateAllEarthRegions,
  getVariablesForBody,
  parseImportedDataset,
  parseTerraAnalogDbPayload,
} from '../data/analocsDatabase';

export type DatabaseConnectionMode = 'builtin' | 'real-json' | 'real-api' | 'custom-upload';

export interface DatabaseConnectionStatus {
  mode: DatabaseConnectionMode;
  label: string;
  endpointUrl?: string;
  moonCount: number;
  marsCount: number;
  earthCount: number;
  lastSyncedAt?: string;
  metadata?: Record<string, unknown>;
}

declare global {
  interface Window {
    TERRA_ANALOG_DB?: Record<string, unknown>;
    TerraAnalogEngine?: {
      getCalendars: () => typeof PLANETARY_OVERVIEWS;
      getSchemas: (body?: CelestialBodyId) => Record<CelestialBodyId, VariableDefinition[]>;
      registerVariable: (varConfig: {
        key: string;
        name?: string;
        label?: string;
        shortLabel?: string;
        unit?: string;
        group?: 'topo' | 'chem' | 'dyn' | VariableCategory;
        category?: VariableCategory;
        maxScale?: number;
        toleranceRange?: number;
        isDynamic?: boolean;
        decimals?: number;
        defaultWeight?: number;
        defaultMinThreshold?: number;
        bodies?: CelestialBodyId[];
        description?: string;
      }) => VariableDefinition[];
      search: (options?: {
        body?: CelestialBodyId;
        targetId?: string;
        targetStartDay?: number;
        durationDays?: number;
        windowTolerancePct?: number;
        controls?: VariableControlsMap;
      }) => EvaluatedEarthRegion[];
      loadDatasetFromUrl: (url: string, apiKey?: string) => Promise<DatabaseConnectionStatus>;
      getConnectionStatus: () => DatabaseConnectionStatus;
    };
  }
}

export interface AutoConnectResult {
  summary: ImportedDatasetSummary | null;
  status: DatabaseConnectionStatus;
}

async function readDatasetResponse(response: Response): Promise<string> {
  const bytes = new Uint8Array(await response.arrayBuffer());
  const isGzip = bytes[0] === 0x1f && bytes[1] === 0x8b;
  if (!isGzip) return new TextDecoder().decode(bytes);

  if (typeof DecompressionStream === 'undefined') {
    throw new Error('This browser does not support gzip dataset decompression.');
  }

  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).text();
}

function buildHeaders(apiKey?: string): HeadersInit {
  const headers: Record<string, string> = {
    Accept: 'application/json',
  };
  const key = apiKey?.trim() || (import.meta.env.VITE_TERRA_API_KEY as string | undefined)?.trim();
  if (key) {
    headers['Authorization'] = `Bearer ${key}`;
    headers['X-API-Key'] = key;
  }
  return headers;
}

export async function connectDatabaseFromUrl(
  url: string,
  apiKey?: string,
): Promise<{ summary: ImportedDatasetSummary; metadata?: Record<string, unknown> }> {
  const cleanUrl = url.trim();
  if (!cleanUrl) {
    throw new Error('Please provide a valid JSON or REST API endpoint URL.');
  }

  const response = await fetch(cleanUrl, {
    method: 'GET',
    headers: buildHeaders(apiKey),
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status} while fetching ${cleanUrl}`);
  }

  const rawText = await readDatasetResponse(response);
  const parsedJson = JSON.parse(rawText);

  if (
    parsedJson &&
    typeof parsedJson === 'object' &&
    !Array.isArray(parsedJson) &&
    'targets' in parsedJson &&
    Array.isArray((parsedJson as Record<string, unknown>).earth_candidates)
  ) {
    const obj = parsedJson as Record<string, unknown>;
    const summary = parseTerraAnalogDbPayload(obj);
    return {
      summary,
      metadata:
        obj.metadata && typeof obj.metadata === 'object'
          ? (obj.metadata as Record<string, unknown>)
          : undefined,
    };
  }

  const summary = parseImportedDataset(rawText, 'auto');
  return { summary };
}

export async function autoConnectDatabase(): Promise<AutoConnectResult | null> {
  // 1. Check inline script-injected bundle (window.TERRA_ANALOG_DB)
  if (
    typeof window !== 'undefined' &&
    window.TERRA_ANALOG_DB &&
    typeof window.TERRA_ANALOG_DB === 'object' &&
    'targets' in window.TERRA_ANALOG_DB
  ) {
    try {
      const summary = parseTerraAnalogDbPayload(window.TERRA_ANALOG_DB);
      const moonCount = summary.planetarySites.filter((s) => s.body === 'moon').length;
      const marsCount = summary.planetarySites.filter((s) => s.body === 'mars').length;
      return {
        summary,
        status: {
          mode: 'real-json',
          label: `Connected: window.TERRA_ANALOG_DB (${summary.earthRegions.length} Earth sites)`,
          moonCount,
          marsCount,
          earthCount: summary.earthRegions.length,
          lastSyncedAt: new Date().toISOString(),
          metadata:
            window.TERRA_ANALOG_DB.metadata && typeof window.TERRA_ANALOG_DB.metadata === 'object'
              ? (window.TERRA_ANALOG_DB.metadata as Record<string, unknown>)
              : undefined,
        },
      };
    } catch {
      // Fall through to HTTP checks
    }
  }

  // 2. Check configured remote API / JSON endpoint from env var
  const envDbUrl = (import.meta.env.VITE_TERRA_DB_URL as string | undefined)?.trim();
  if (envDbUrl) {
    try {
      const { summary, metadata } = await connectDatabaseFromUrl(envDbUrl);
      const moonCount = summary.planetarySites.filter((s) => s.body === 'moon').length;
      const marsCount = summary.planetarySites.filter((s) => s.body === 'mars').length;
      return {
        summary,
        status: {
          mode: 'real-api',
          label: `Connected: External DB Endpoint (${summary.earthRegions.length} Earth sites)`,
          endpointUrl: envDbUrl,
          moonCount,
          marsCount,
          earthCount: summary.earthRegions.length,
          lastSyncedAt: new Date().toISOString(),
          metadata,
        },
      };
    } catch {
      // Fall through to local /datos_4d.json check
    }
  }

  // Production ships only the compressed export; development serves the source JSON.
  const datasetPath = `${import.meta.env.BASE_URL}datos_4d.json`;
  const candidatePaths = import.meta.env.PROD
    ? [`${datasetPath}.gz`, datasetPath]
    : [datasetPath];
  for (const candidatePath of candidatePaths) {
    try {
      const res = await fetch(candidatePath, { cache: 'no-store' });
      if (res.ok) {
        const contentType = res.headers.get('content-type') || '';
        const text = await readDatasetResponse(res);
        if (!text.trim().startsWith('<') && (contentType.includes('json') || text.trim().startsWith('{'))) {
          const obj = JSON.parse(text) as Record<string, unknown>;
          if (obj && 'targets' in obj && Array.isArray(obj.earth_candidates)) {
            const summary = parseTerraAnalogDbPayload(obj);
            const moonCount = summary.planetarySites.filter((s) => s.body === 'moon').length;
            const marsCount = summary.planetarySites.filter((s) => s.body === 'mars').length;
            return {
              summary,
              status: {
                mode: 'real-json',
                label: `Connected: ${candidatePath} (${summary.earthRegions.length} Earth sites)`,
                endpointUrl: candidatePath,
                moonCount,
                marsCount,
                earthCount: summary.earthRegions.length,
                lastSyncedAt: new Date().toISOString(),
                metadata:
                  obj.metadata && typeof obj.metadata === 'object'
                    ? (obj.metadata as Record<string, unknown>)
                    : undefined,
              },
            };
          }
        }
      }
    } catch {
      // Try next static path
    }
  }

  return null;
}

export interface EngineBridgeContext {
  getState: () => {
    selectedBody: CelestialBodyId;
    selectedSiteId: string;
    targetStartDay: number;
    durationDays: number;
    windowTolerancePct: number;
    controls: VariableControlsMap;
    planetarySites: PlanetarySite[];
    earthRegions: EarthAnalogRegion[];
    customVariables: VariableDefinition[];
    moonSchemaOverride?: VariableDefinition[];
    marsSchemaOverride?: VariableDefinition[];
    dbStatus: DatabaseConnectionStatus;
  };
  onRegisterVariable: (def: VariableDefinition) => void;
  onLoadFromUrl: (url: string, apiKey?: string) => Promise<DatabaseConnectionStatus>;
}

export function installTerraAnalogEngine(bridge: EngineBridgeContext): () => void {
  if (typeof window === 'undefined') return () => {};

  window.TerraAnalogEngine = {
    getCalendars: () => PLANETARY_OVERVIEWS,
    getSchemas: (body) => {
      const st = bridge.getState();
      const moon = getVariablesForBody('moon', st.customVariables, st.moonSchemaOverride);
      const mars = getVariablesForBody('mars', st.customVariables, st.marsSchemaOverride);
      if (body === 'moon') return { moon, mars: [] };
      if (body === 'mars') return { moon: [], mars };
      return { moon, mars };
    },
    registerVariable: (cfg) => {
      const grp = cfg.group ?? cfg.category ?? 'geology';
      const category: VariableCategory =
        grp === 'topo' || grp === 'topography'
          ? 'topography'
          : grp === 'dyn' || grp === 'dynamic'
            ? 'dynamic'
            : 'geology';
      const label = (cfg.name || cfg.label || cfg.key).trim();
      const newDef: VariableDefinition = {
        key: cfg.key.trim(),
        label,
        shortLabel: (cfg.shortLabel || label).slice(0, 14),
        category,
        isDynamic: cfg.isDynamic ?? category === 'dynamic',
        unit: cfg.unit ?? '',
        toleranceRange: Number(cfg.maxScale ?? cfg.toleranceRange) || 10,
        decimals: cfg.decimals ?? 2,
        defaultWeight: cfg.defaultWeight ?? 0.08,
        defaultMinThreshold: cfg.defaultMinThreshold ?? 50,
        defaultEnabled: true,
        bodies: cfg.bodies,
        description:
          cfg.description || `Runtime extensible variable (${category}) registered via TerraAnalogEngine.`,
      };
      bridge.onRegisterVariable(newDef);
      const st = bridge.getState();
      return getVariablesForBody(
        st.selectedBody,
        [...st.customVariables, newDef],
        st.selectedBody === 'moon' ? st.moonSchemaOverride : st.marsSchemaOverride,
      );
    },
    search: (options = {}) => {
      const st = bridge.getState();
      const body = options.body ?? st.selectedBody;
      const bodySites = st.planetarySites.filter((s) => s.body === body);
      const targetSite =
        (options.targetId ? bodySites.find((s) => s.id === options.targetId) : undefined) ??
        bodySites.find((s) => s.id === st.selectedSiteId) ??
        bodySites[0];
      if (!targetSite) return [];
      const activeVars = getVariablesForBody(
        body,
        st.customVariables,
        body === 'moon' ? st.moonSchemaOverride : st.marsSchemaOverride,
      );
      return evaluateAllEarthRegions(targetSite, st.earthRegions, {
        targetStartDay: options.targetStartDay ?? st.targetStartDay,
        durationDays: options.durationDays ?? st.durationDays,
        windowTolerancePct: options.windowTolerancePct ?? st.windowTolerancePct,
        controls: options.controls ?? st.controls,
        activeVariables: activeVars,
      });
    },
    loadDatasetFromUrl: (url: string, apiKey?: string) => bridge.onLoadFromUrl(url, apiKey),
    getConnectionStatus: () => bridge.getState().dbStatus,
  };

  return () => {
    delete window.TerraAnalogEngine;
  };
}
