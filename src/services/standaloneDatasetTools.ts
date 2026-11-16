import {
  ALL_BUILTIN_VARIABLES,
  EarthAnalogRegion,
  ImportedDatasetSummary,
  PlanetarySite,
  VariableCategory,
  VariableControlsMap,
  VariableDefinition,
  getVariablesForBody,
  mapRawVariableKey,
  parseImportedDataset,
  parseTerraAnalogDbPayload,
} from '../data/analocsDatabase';

const COLUMN_ALIAS_MAP: Record<string, string> = {
  id: 'id',
  codigo: 'id',
  code: 'id',
  nombre: 'name',
  nombre_sitio: 'name',
  nombre_region: 'name',
  sitio: 'name',
  lugar: 'name',
  localidad: 'name',
  estacion: 'name',
  site: 'name',
  site_name: 'name',
  region_name: 'name',
  location: 'name',
  pais: 'country',
  country: 'country',
  nacion: 'country',
  region: 'subRegion',
  subregion: 'subRegion',
  estado: 'subRegion',
  provincia: 'subRegion',
  pais_region: 'subRegion',
  continente: 'continent',
  continent: 'continent',
  categoria: 'geologicalCategory',
  categoria_analoga: 'geologicalCategory',
  tipo_geologico: 'geologicalCategory',
  geologia: 'geologicalCategory',
  latitud: 'lat',
  latitude: 'lat',
  lat: 'lat',
  y: 'lat',
  longitud: 'lon',
  longitude: 'lon',
  lon: 'lon',
  lng: 'lon',
  long: 'lon',
  x: 'lon',
  elevacion: 'elevationM',
  elevacion_m: 'elevationM',
  elevation: 'elevationM',
  altitud: 'elevationM',
  altitude: 'elevationM',
  altura: 'elevationM',
  pendiente: 'slopeDeg',
  pendiente_deg: 'slopeDeg',
  pendiente_media: 'slopeDeg',
  inclinacion: 'slopeDeg',
  slope: 'slopeDeg',
  slope_deg: 'slopeDeg',
  azimut: 'azimuthDeg',
  azimut_deg: 'azimuthDeg',
  azimuth: 'azimuthDeg',
  orientacion: 'azimuthDeg',
  aspect: 'azimuthDeg',
  rugosidad: 'rmsRoughnessM',
  rugosidad_rms: 'rmsRoughnessM',
  rms: 'rmsRoughnessM',
  rms_m: 'rmsRoughnessM',
  roughness: 'rmsRoughnessM',
  flujo_solar: 'solarFluxWm2',
  flujo_solar_wm2: 'solarFluxWm2',
  irradiancia: 'solarFluxWm2',
  radiacion_solar: 'solarFluxWm2',
  solar_flux: 'solarFluxWm2',
  solar: 'solarFluxWm2',
  insolacion: 'solarFluxWm2',
  albedo: 'albedo',
  reflectancia: 'albedo',
  temp_min: 'minTempK',
  temp_min_k: 'minTempK',
  min_temp_k: 'minTempK',
  temperatura_min: 'minTempK',
  temperatura_minima: 'minTempK',
  t_min: 'minTempK',
  tmin: 'minTempK',
  sio2: 'sio2Pct',
  sio2_pct: 'sio2Pct',
  silice: 'sio2Pct',
  silica: 'sio2Pct',
  feo: 'feoPct',
  feo_pct: 'feoPct',
  hierro: 'feoPct',
  tio2: 'tio2Pct',
  tio2_pct: 'tio2Pct',
  titanio: 'tio2Pct',
  al2o3: 'al2o3Pct',
  al2o3_pct: 'al2o3Pct',
  alumina: 'al2o3Pct',
  arcillas: 'clayIndex',
  indice_arcillas: 'clayIndex',
  filosilicatos: 'clayIndex',
  clay: 'clayIndex',
  clays: 'clayIndex',
  sulfatos: 'sulfateIndex',
  indice_sulfatos: 'sulfateIndex',
  sulfates: 'sulfateIndex',
  sulfate: 'sulfateIndex',
  carbonatos: 'carbonateIndex',
  indice_carbonatos: 'carbonateIndex',
  carbonates: 'carbonateIndex',
  carbonate: 'carbonateIndex',
  agua_subsuelo: 'subsurfaceWaterPct',
  agua_subsuelo_pct: 'subsurfaceWaterPct',
  agua: 'subsurfaceWaterPct',
  h2o: 'subsurfaceWaterPct',
  h2o_pct: 'subsurfaceWaterPct',
  humedad_subsuelo: 'subsurfaceWaterPct',
  hielo_subsuelo: 'subsurfaceWaterPct',
  water: 'subsurfaceWaterPct',
  inercia_termica: 'thermalInertiaTiu',
  inercia_termica_tiu: 'thermalInertiaTiu',
  thermal_inertia: 'thermalInertiaTiu',
  tiu: 'thermalInertiaTiu',
  polvo: 'dustOpticalDepth',
  polvo_dod: 'dustOpticalDepth',
  opacidad_polvo: 'dustOpticalDepth',
  dust: 'dustOpticalDepth',
  dod: 'dustOpticalDepth',
  cuerpo: 'body',
  planeta: 'body',
  destino: 'body',
  target_body: 'body',
  body: 'body',
  notas: 'fieldNotes',
  observaciones: 'fieldNotes',
  descripcion: 'fieldNotes',
};

const KNOWN_VAR_BY_KEY = new Map(ALL_BUILTIN_VARIABLES.map((v) => [v.key, v]));
const META_COLS = new Set([
  'id',
  'codigo',
  'code',
  'name',
  'site_name',
  'region_name',
  'subregion',
  'country',
  'continent',
  'geologicalcategory',
  'body',
  'planet',
  'destination',
  'lat',
  'latitude',
  'lon',
  'longitude',
  'elevationm',
  'elevation',
  'elevation_m',
  'fieldnotes',
  'notes',
  'coordinateslabel',
  'region',
  'missiontag',
  'geologysummary',
]);

function cleanHeaderToken(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/[%°]/g, ' ')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function escapeCsvCell(val: unknown): string {
  const s = String(val ?? '');
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function parseNumericCell(raw: string | undefined): number {
  if (!raw) return NaN;
  const cleaned = raw.trim().replace(/,/g, '.').replace(/[%°]/g, '');
  if (!cleaned) return NaN;
  return Number(cleaned);
}

export function resolveSpreadsheetHeader(origHeader: string): {
  mappedKey: string;
  confidence: 'exact' | 'alias' | 'fuzzy' | 'extra';
} {
  const directLower = origHeader.trim().toLowerCase().replace(/\s+/g, '_');
  const clean = cleanHeaderToken(origHeader);

  if (KNOWN_VAR_BY_KEY.has(origHeader.trim())) {
    return { mappedKey: origHeader.trim(), confidence: 'exact' };
  }
  if (COLUMN_ALIAS_MAP[directLower]) {
    return { mappedKey: COLUMN_ALIAS_MAP[directLower], confidence: 'alias' };
  }
  if (COLUMN_ALIAS_MAP[clean]) {
    return { mappedKey: COLUMN_ALIAS_MAP[clean], confidence: 'alias' };
  }

  const fromDb = mapRawVariableKey(clean);
  if (fromDb !== clean && KNOWN_VAR_BY_KEY.has(fromDb)) {
    return { mappedKey: fromDb, confidence: 'alias' };
  }

  if (/^(lat|latitud)/.test(clean)) return { mappedKey: 'lat', confidence: 'fuzzy' };
  if (/^(lon|lng|longitud)/.test(clean)) return { mappedKey: 'lon', confidence: 'fuzzy' };
  if (/elev|altitud|height_m/.test(clean)) return { mappedKey: 'elevationM', confidence: 'fuzzy' };
  if (/slope|pendiente|inclin/.test(clean)) return { mappedKey: 'slopeDeg', confidence: 'fuzzy' };
  if (/azimut|aspect|orient/.test(clean)) return { mappedKey: 'azimuthDeg', confidence: 'fuzzy' };
  if (/rough|rugos|rms/.test(clean)) return { mappedKey: 'rmsRoughnessM', confidence: 'fuzzy' };
  if (/solar|flujo|irrad|insol/.test(clean)) return { mappedKey: 'solarFluxWm2', confidence: 'fuzzy' };
  if (/albedo|reflect/.test(clean)) return { mappedKey: 'albedo', confidence: 'fuzzy' };
  if (/(temp|tmin|t_min)/.test(clean)) return { mappedKey: 'minTempK', confidence: 'fuzzy' };
  if (/sio2|silic/.test(clean)) return { mappedKey: 'sio2Pct', confidence: 'fuzzy' };
  if (/feo|iron|hierro/.test(clean)) return { mappedKey: 'feoPct', confidence: 'fuzzy' };
  if (/tio2|titan/.test(clean)) return { mappedKey: 'tio2Pct', confidence: 'fuzzy' };
  if (/al2o3|alumin/.test(clean)) return { mappedKey: 'al2o3Pct', confidence: 'fuzzy' };
  if (/clay|arcill|filosilic|phyllo/.test(clean)) return { mappedKey: 'clayIndex', confidence: 'fuzzy' };
  if (/sulfat|gypsum|yeso/.test(clean)) return { mappedKey: 'sulfateIndex', confidence: 'fuzzy' };
  if (/carbonat/.test(clean)) return { mappedKey: 'carbonateIndex', confidence: 'fuzzy' };
  if (/water|agua|h2o|ice|hielo|moisture|humed/.test(clean))
    return { mappedKey: 'subsurfaceWaterPct', confidence: 'fuzzy' };
  if (/inertia|inercia|tiu/.test(clean))
    return { mappedKey: 'thermalInertiaTiu', confidence: 'fuzzy' };
  if (/dust|polvo|opac|dod|tau/.test(clean))
    return { mappedKey: 'dustOpticalDepth', confidence: 'fuzzy' };
  if (/^(nombre|sitio|site|region_name|lugar|station)/.test(clean))
    return { mappedKey: 'name', confidence: 'fuzzy' };
  if (/pais|country/.test(clean)) return { mappedKey: 'country', confidence: 'fuzzy' };
  if (/continente|continent/.test(clean)) return { mappedKey: 'continent', confidence: 'fuzzy' };
  if (/cuerpo|planeta|body|destino|target/.test(clean)) return { mappedKey: 'body', confidence: 'fuzzy' };
  if (/categ|geo_type|tipo/.test(clean))
    return { mappedKey: 'geologicalCategory', confidence: 'fuzzy' };

  return { mappedKey: clean || origHeader.trim(), confidence: 'extra' };
}

function normalizeRawHeadersCsv(rawCsv: string): {
  normalizedCsv: string;
  originalHeaders: string[];
  rows: Record<string, string>[];
} {
  const lines = rawCsv
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  if (lines.length < 2) {
    return { normalizedCsv: rawCsv, originalHeaders: [], rows: [] };
  }

  const firstLine = lines[0];
  const commaCount = (firstLine.match(/,/g) ?? []).length;
  const tabCount = (firstLine.match(/\t/g) ?? []).length;
  const semiCount = (firstLine.match(/;/g) ?? []).length;
  const delim = tabCount > commaCount ? '\t' : semiCount > commaCount ? ';' : ',';

  const splitLine = (line: string): string[] => {
    const res: string[] = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') inQuotes = !inQuotes;
      else if (ch === delim && !inQuotes) {
        res.push(cur.trim());
        cur = '';
      } else cur += ch;
    }
    res.push(cur.trim());
    return res;
  };

  const originalHeaders = splitLine(lines[0]).map((h) => h.replace(/^"|"$/g, '').trim());
  const mappedHeaders = originalHeaders.map((h) => resolveSpreadsheetHeader(h).mappedKey);

  const rows: Record<string, string>[] = lines.slice(1).map((line) => {
    const cols = splitLine(line);
    const obj: Record<string, string> = {};
    originalHeaders.forEach((h, idx) => {
      obj[h] = (cols[idx] ?? '').replace(/^"|"$/g, '').trim();
    });
    return obj;
  });

  const normalizedLines = lines
    .slice(1)
    .map((line) => splitLine(line).map((c) => escapeCsvCell(c.replace(/^"|"$/g, ''))).join(','));

  const normalizedCsv = [mappedHeaders.map(escapeCsvCell).join(','), ...normalizedLines].join('\n');
  return { normalizedCsv, originalHeaders, rows };
}

export interface ExtraNumericColumn {
  sourceCol: string;
  suggestedKey: string;
  minVal: number;
  maxVal: number;
  suggestedRange: number;
  category: VariableCategory;
  sourceFile?: string;
}

export interface VariableWeightRecommendation {
  key: string;
  label: string;
  category: VariableCategory;
  coveragePct: number;
  stdDev: number;
  normalizedSpread: number;
  suggestedWeight: number;
  suggestedMinThreshold: number;
  rationale: string;
}

export interface StandaloneDatasetAnalysis {
  sourceName: string;
  formatLabel: string;
  summary: ImportedDatasetSummary;
  mappedVariables: Array<{
    sourceCol: string;
    varKey: string;
    label: string;
    confidence?: 'exact' | 'alias' | 'fuzzy';
    sourceFile?: string;
  }>;
  unmappedNumericColumns: ExtraNumericColumn[];
  hasExplicitDailySeries: boolean;
  estimatedEvalMs: number;
  weightRecommendations: VariableWeightRecommendation[];
  recommendedControls: VariableControlsMap;
  scannedFiles?: Array<{
    fileName: string;
    status: 'parsed' | 'skipped';
    detail: string;
    planetaryCount: number;
    earthCount: number;
  }>;
}

export function buildCustomVariableFromColumn(col: ExtraNumericColumn): VariableDefinition {
  return {
    key: col.suggestedKey,
    label: col.sourceCol,
    shortLabel: col.sourceCol.slice(0, 14),
    category: col.category,
    isDynamic: col.category === 'dynamic',
    unit: '',
    toleranceRange: col.suggestedRange,
    decimals: 2,
    defaultWeight: 0.08,
    defaultMinThreshold: 55,
    defaultEnabled: true,
    description: `Auto-mapped numeric column "${col.sourceCol}".`,
  };
}

export function computeOptimalWeightRecommendations(
  summary: ImportedDatasetSummary,
  extraVars: VariableDefinition[] = [],
): {
  recommendations: VariableWeightRecommendation[];
  recommendedControls: VariableControlsMap;
} {
  const allEntities = [...summary.earthRegions, ...summary.planetarySites];
  const candidateBody =
    summary.planetarySites.some((s) => s.body === 'mars') &&
    !summary.planetarySites.some((s) => s.body === 'moon')
      ? 'mars'
      : 'moon';

  const schemaVars = [
    ...getVariablesForBody(
      candidateBody,
      extraVars,
      candidateBody === 'moon' ? summary.moonVariables : summary.marsVariables,
    ),
  ];

  if (summary.planetarySites.some((s) => s.body === 'mars') && candidateBody === 'moon') {
    for (const mv of getVariablesForBody('mars', extraVars, summary.marsVariables)) {
      if (!schemaVars.some((sv) => sv.key === mv.key)) {
        schemaVars.push(mv);
      }
    }
  }

  const earthPool = summary.earthRegions.length > 0 ? summary.earthRegions : summary.planetarySites;

  const rawScores = schemaVars.map((v) => {
    const earthVals = earthPool
      .map((ent) => ent.metrics[v.key])
      .filter((val): val is number => Number.isFinite(val));
    const allVals = allEntities
      .map((ent) => ent.metrics[v.key])
      .filter((val): val is number => Number.isFinite(val));

    const coveragePct =
      allEntities.length > 0 ? Math.round((allVals.length / allEntities.length) * 100) : 0;

    let stdDev = 0;
    if (earthVals.length >= 2) {
      const mean = earthVals.reduce((a, b) => a + b, 0) / earthVals.length;
      const variance =
        earthVals.reduce((acc, val) => acc + Math.pow(val - mean, 2), 0) / earthVals.length;
      stdDev = Math.sqrt(variance);
    }

    const normalizedSpread = Math.min(1.2, stdDev / Math.max(1e-4, v.toleranceRange));
    const isConstantFallback = earthVals.length >= 3 && stdDev < 1e-4;
    const categoryMultiplier =
      v.category === 'geology' ? 1.12 : v.category === 'dynamic' ? 1.15 : 1.05;

    const rawScore = isConstantFallback
      ? 0.05
      : (0.25 + normalizedSpread * 0.75) * (0.3 + 0.7 * (coveragePct / 100)) * categoryMultiplier;

    return {
      def: v,
      coveragePct,
      stdDev: Math.round(stdDev * 100) / 100,
      normalizedSpread: Math.round(normalizedSpread * 100) / 100,
      isConstantFallback,
      rawScore,
    };
  });

  const sumScore = rawScores.reduce((acc, s) => acc + s.rawScore, 0) || 1;

  const recommendations: VariableWeightRecommendation[] = rawScores
    .map((s) => {
      const targetWeight = Math.max(
        0.02,
        Math.min(0.4, Math.round((s.rawScore / sumScore) * 100) / 100),
      );
      const suggestedMinThreshold = s.isConstantFallback
        ? 45
        : s.normalizedSpread > 0.6
          ? 55
          : 60;
      const rationale = s.isConstantFallback
        ? `Constant values across rows (σ=${s.stdDev}); reduced weight so varying measurements lead.`
        : `${s.coveragePct}% coverage · σ=${s.stdDev} (${Math.round(s.normalizedSpread * 100)}% of R).`;

      return {
        key: s.def.key,
        label: s.def.label,
        category: s.def.category,
        coveragePct: s.coveragePct,
        stdDev: s.stdDev,
        normalizedSpread: s.normalizedSpread,
        suggestedWeight: targetWeight,
        suggestedMinThreshold,
        rationale,
      };
    })
    .sort((a, b) => b.suggestedWeight - a.suggestedWeight);

  const recommendedControls: VariableControlsMap = {};
  recommendations.forEach((rec) => {
    const cfg: VariableControlsMap[string] = {
      enabled: !rec.rationale.startsWith('Constant') || rec.coveragePct >= 50,
      weight: rec.suggestedWeight,
      minThreshold: rec.suggestedMinThreshold,
    };
    recommendedControls[rec.key] = cfg;
  });

  return { recommendations, recommendedControls };
}

export function analyzeLocalPayload(
  rawText: string,
  fileName: string,
  targetHint: 'auto' | 'planetary' | 'earth' = 'auto',
): StandaloneDatasetAnalysis {
  const trimmed = rawText.trim();
  if (!trimmed) {
    throw new Error(`"${fileName}" is empty.`);
  }

  let summary: ImportedDatasetSummary;
  let formatLabel = 'Tabular CSV / TSV';
  const mappedVariables: StandaloneDatasetAnalysis['mappedVariables'] = [];
  const unmappedNumericColumns: ExtraNumericColumn[] = [];
  let hasExplicitDailySeries = false;

  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    const parsed = JSON.parse(trimmed);
    if (
      parsed &&
      typeof parsed === 'object' &&
      !Array.isArray(parsed) &&
      'targets' in parsed &&
      Array.isArray((parsed as Record<string, unknown>).earth_candidates)
    ) {
      formatLabel = 'Standalone 4D Bundle (datos_4d.json)';
      summary = parseTerraAnalogDbPayload(parsed as Record<string, unknown>);
      const rawEarth = (parsed as Record<string, unknown>).earth_candidates as Record<
        string,
        unknown
      >[];
      hasExplicitDailySeries = rawEarth.some(
        (e) => e.series_diarias && typeof e.series_diarias === 'object',
      );
    } else {
      formatLabel = 'Structured JSON Dataset';
      summary = parseImportedDataset(trimmed, targetHint);
      hasExplicitDailySeries =
        summary.earthRegions.some((r) => r.dailySolarFluxWm2.length === 365) ||
        summary.planetarySites.some((s) => s.dailySolarFluxWm2.length >= 30);
    }

    const sampleEntity = summary.earthRegions[0] ?? summary.planetarySites[0];
    if (sampleEntity) {
      Object.keys(sampleEntity.metrics).forEach((k) => {
        const known = KNOWN_VAR_BY_KEY.get(k);
        if (known) {
          mappedVariables.push({
            sourceCol: k,
            varKey: k,
            label: known.label,
            confidence: 'exact',
            sourceFile: fileName,
          });
        } else {
          const vals = [...summary.earthRegions, ...summary.planetarySites]
            .map((ent) => ent.metrics[k])
            .filter((n) => Number.isFinite(n));
          if (vals.length > 0) {
            const minVal = Math.min(...vals);
            const maxVal = Math.max(...vals);
            unmappedNumericColumns.push({
              sourceCol: k,
              suggestedKey: k,
              minVal,
              maxVal,
              suggestedRange: Math.max(1, Math.round((maxVal - minVal) * 1.25 * 100) / 100),
              category: /temp|flux|solar|water|dust|thermal/i.test(k) ? 'dynamic' : 'geology',
              sourceFile: fileName,
            });
          }
        }
      });
    }
  } else {
    const { normalizedCsv, originalHeaders, rows } = normalizeRawHeadersCsv(trimmed);
    summary = parseImportedDataset(normalizedCsv, targetHint);

    const extraMetricValues = new Map<string, number[]>();
    originalHeaders.forEach((orig) => {
      const resolved = resolveSpreadsheetHeader(orig);
      const known = KNOWN_VAR_BY_KEY.get(resolved.mappedKey);
      if (known) {
        mappedVariables.push({
          sourceCol: orig,
          varKey: known.key,
          label: known.label,
          confidence: resolved.confidence === 'extra' ? 'alias' : resolved.confidence,
          sourceFile: fileName,
        });
        return;
      }
      const cleanOrig = cleanHeaderToken(orig);
      if (META_COLS.has(cleanOrig) || META_COLS.has(resolved.mappedKey.toLowerCase())) return;

      const numericVals = rows
        .map((r) => parseNumericCell(r[orig]))
        .filter((n) => Number.isFinite(n));
      if (numericVals.length >= Math.max(1, Math.floor(rows.length * 0.5))) {
        extraMetricValues.set(orig, numericVals);
      }
    });

    extraMetricValues.forEach((vals, orig) => {
      const suggestedKey = cleanHeaderToken(orig);
      if (!suggestedKey) return;
      const minVal = Math.min(...vals);
      const maxVal = Math.max(...vals);
      unmappedNumericColumns.push({
        sourceCol: orig,
        suggestedKey,
        minVal,
        maxVal,
        suggestedRange: Math.max(1, Math.round((maxVal - minVal) * 1.25 * 100) / 100),
        category: /temp|flux|solar|water|dust|thermal|rad|irrad/i.test(orig)
          ? 'dynamic'
          : /slope|pend|rough|rugos|elev|alt|azim/i.test(orig)
            ? 'topography'
            : 'geology',
        sourceFile: fileName,
      });

      rows.forEach((row, idx) => {
        const val = parseNumericCell(row[orig]);
        if (!Number.isFinite(val)) return;
        if (summary.earthRegions[idx]) {
          summary.earthRegions[idx].metrics[suggestedKey] = val;
        }
        if (summary.planetarySites[idx]) {
          summary.planetarySites[idx].metrics[suggestedKey] = val;
        }
      });
    });
  }

  const extraVarDefs = unmappedNumericColumns.map(buildCustomVariableFromColumn);
  const { recommendations, recommendedControls } = computeOptimalWeightRecommendations(
    summary,
    extraVarDefs,
  );

  return {
    sourceName: fileName,
    formatLabel,
    summary,
    mappedVariables,
    unmappedNumericColumns,
    hasExplicitDailySeries,
    estimatedEvalMs: Math.max(1, Math.round(summary.earthRegions.length * 0.08)),
    weightRecommendations: recommendations,
    recommendedControls,
  };
}

export async function analyzeAndMergeLocalFiles(
  fileList: File[],
  targetHint: 'auto' | 'planetary' | 'earth' = 'auto',
): Promise<StandaloneDatasetAnalysis> {
  const scannedFiles: NonNullable<StandaloneDatasetAnalysis['scannedFiles']> = [];
  const mergedPlanetary: PlanetarySite[] = [];
  const mergedEarth: EarthAnalogRegion[] = [];
  let moonVariables: VariableDefinition[] | undefined;
  let marsVariables: VariableDefinition[] | undefined;
  const mappedDedup = new Map<string, StandaloneDatasetAnalysis['mappedVariables'][number]>();
  const extraDedup = new Map<string, ExtraNumericColumn>();
  let anySeries = false;

  for (const file of fileList) {
    const lower = file.name.toLowerCase();
    if (
      !lower.endsWith('.json') &&
      !lower.endsWith('.csv') &&
      !lower.endsWith('.tsv') &&
      !lower.endsWith('.txt')
    ) {
      scannedFiles.push({
        fileName: file.name,
        status: 'skipped',
        detail: 'Unsupported format (use .csv, .tsv, or .json)',
        planetaryCount: 0,
        earthCount: 0,
      });
      continue;
    }

    try {
      const text = await file.text();
      const single = analyzeLocalPayload(text, file.name, targetHint);
      if (single.summary.moonVariables) moonVariables = single.summary.moonVariables;
      if (single.summary.marsVariables) marsVariables = single.summary.marsVariables;
      anySeries = anySeries || single.hasExplicitDailySeries;

      mergedPlanetary.push(...single.summary.planetarySites);
      mergedEarth.push(...single.summary.earthRegions);
      single.mappedVariables.forEach((mv) =>
        mappedDedup.set(`${mv.sourceCol}::${mv.varKey}`, mv),
      );
      single.unmappedNumericColumns.forEach((col) => extraDedup.set(col.suggestedKey, col));

      scannedFiles.push({
        fileName: file.name,
        status: 'parsed',
        detail: `${single.formatLabel} · ${single.mappedVariables.length} mapped cols`,
        planetaryCount: single.summary.planetarySites.length,
        earthCount: single.summary.earthRegions.length,
      });
    } catch (err) {
      scannedFiles.push({
        fileName: file.name,
        status: 'skipped',
        detail: err instanceof Error ? err.message : 'Parse error',
        planetaryCount: 0,
        earthCount: 0,
      });
    }
  }

  const dedupPlanetaryMap = new Map<string, PlanetarySite>();
  for (const p of mergedPlanetary) {
    const key = `${p.body}::${p.name.toLowerCase()}::${p.lat.toFixed(2)},${p.lon.toFixed(2)}`;
    const prev = dedupPlanetaryMap.get(key);
    if (!prev) dedupPlanetaryMap.set(key, p);
    else {
      dedupPlanetaryMap.set(key, {
        ...prev,
        metrics: { ...prev.metrics, ...p.metrics },
        dailySeries: { ...(prev.dailySeries ?? {}), ...(p.dailySeries ?? {}) },
      });
    }
  }

  const dedupEarthMap = new Map<string, EarthAnalogRegion>();
  for (const e of mergedEarth) {
    const key = `${e.name.toLowerCase()}::${e.lat.toFixed(2)},${e.lon.toFixed(2)}`;
    const prev = dedupEarthMap.get(key);
    if (!prev) dedupEarthMap.set(key, e);
    else {
      dedupEarthMap.set(key, {
        ...prev,
        metrics: { ...prev.metrics, ...e.metrics },
        dailySeries: { ...(prev.dailySeries ?? {}), ...(e.dailySeries ?? {}) },
        directAnalogTargetIds: Array.from(
          new Set([...(prev.directAnalogTargetIds ?? []), ...(e.directAnalogTargetIds ?? [])]),
        ),
      });
    }
  }

  const finalPlanetary = Array.from(dedupPlanetaryMap.values());
  const finalEarth = Array.from(dedupEarthMap.values());

  if (finalPlanetary.length === 0 && finalEarth.length === 0) {
    throw new Error('No parseable CSV, TSV, or JSON analog records found in the selected files.');
  }

  const summary: ImportedDatasetSummary = {
    planetarySites: finalPlanetary,
    earthRegions: finalEarth,
    moonVariables,
    marsVariables,
    notes: `Merged ${scannedFiles.filter((s) => s.status === 'parsed').length} local file(s): ${finalPlanetary.length} Planetary · ${finalEarth.length} Earth (365d).`,
  };

  const unmappedNumericColumns = Array.from(extraDedup.values());
  const extraVarDefs = unmappedNumericColumns.map(buildCustomVariableFromColumn);
  const { recommendations, recommendedControls } = computeOptimalWeightRecommendations(
    summary,
    extraVarDefs,
  );

  return {
    sourceName: `${fileList.length} Local Files`,
    formatLabel: `Batch Merge (${scannedFiles.filter((s) => s.status === 'parsed').length} files)`,
    summary,
    mappedVariables: Array.from(mappedDedup.values()),
    unmappedNumericColumns,
    hasExplicitDailySeries: anySeries,
    estimatedEvalMs: Math.max(1, Math.round(finalEarth.length * 0.08)),
    weightRecommendations: recommendations,
    recommendedControls,
    scannedFiles,
  };
}

// Build a standalone, GoDaddy-ready datos_4d.json bundle with zero external account dependency
export function buildPortableDatos4dPayload(params: {
  planetarySites: PlanetarySite[];
  earthRegions: EarthAnalogRegion[];
  moonVariables: VariableDefinition[];
  marsVariables: VariableDefinition[];
  controls: VariableControlsMap;
}): Record<string, unknown> {
  const serializeSchema = (vars: VariableDefinition[]) =>
    vars.map((v) => ({
      key: v.key,
      name: v.label,
      fullName: v.description,
      unit: v.unit,
      group: v.category === 'topography' ? 'topo' : v.category === 'dynamic' ? 'dyn' : 'chem',
      isDynamic: v.isDynamic,
      maxScale: v.toleranceRange,
      isAngular: Boolean(v.isCircularDeg),
      decimals: v.decimals,
      defaultWeight: params.controls[v.key]?.weight ?? v.defaultWeight,
      defaultThreshold: (params.controls[v.key]?.minThreshold ?? v.defaultMinThreshold) / 100,
      defaultEnabled: params.controls[v.key]?.enabled ?? v.defaultEnabled !== false,
    }));

  return {
    metadata: {
      generator: 'analocs Standalone GoDaddy Bundle',
      generatedAt: new Date().toISOString(),
      accountIndependent: true,
      hostingNote: 'Place as /datos_4d.json in GoDaddy public_html/ or serve from any static/REST host.',
    },
    recommended_controls: params.controls,
    esquema_variables: {
      moon: serializeSchema(params.moonVariables),
      mars: serializeSchema(params.marsVariables),
    },
    targets: params.planetarySites.map((p) => ({
      id: p.id,
      body: p.body,
      name: p.name,
      region: p.region,
      missionTag: p.missionTag,
      coords: [p.lat, p.lon],
      elevacion_m: p.elevationM,
      region_desc: p.geologySummary,
      fuentes: p.planetarySources,
      estaticas: p.metrics,
      series_diarias: p.dailySeries ?? {
        solarFluxWm2: p.dailySolarFluxWm2,
        minTempK: p.dailyMinTempK,
      },
    })),
    earth_candidates: params.earthRegions.map((e) => ({
      id: e.id,
      name: e.name,
      pais_region: e.subRegion,
      country: e.country,
      continente: e.continent,
      categoria_analoga: e.geologicalCategory,
      coords: [e.lat, e.lon],
      elevacion_m: e.elevationM,
      analogos_luna: (e.directAnalogTargetIds ?? []).filter((id) => id.startsWith('moon')),
      analogos_marte: (e.directAnalogTargetIds ?? []).filter((id) => id.startsWith('mars')),
      estaticas: e.metrics,
      series_diarias: e.dailySeries ?? {
        solarFluxWm2: e.dailySolarFluxWm2,
        minTempK: e.dailyMinTempK,
      },
      trazabilidad: e.traceability
        ? {
            fuentes: e.traceability.earthSources,
            resolucion: e.traceability.resolution,
            cobertura_datos: e.traceability.coverage,
            limitaciones: e.traceability.limitations,
            hashes_sha256: e.traceability.sha256Hashes,
            urls_oficiales: e.traceability.officialUrls,
          }
        : undefined,
    })),
  };
}

export function downloadStandaloneDatos4dJson(params: {
  planetarySites: PlanetarySite[];
  earthRegions: EarthAnalogRegion[];
  moonVariables: VariableDefinition[];
  marsVariables: VariableDefinition[];
  controls: VariableControlsMap;
}): void {
  const payload = buildPortableDatos4dPayload(params);
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'datos_4d.json';
  a.click();
  URL.revokeObjectURL(url);
}
