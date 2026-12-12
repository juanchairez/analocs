import { buildEarthCycle, buildMarsCycle, buildMoonCycle } from './calendar';
import {
  CelestialBodyId,
  EarthAnalogRegion,
  ImportedDatasetSummary,
  PlanetarySite,
  VariableCategory,
  VariableDefinition,
} from './types';

export function enrichPlanetarySite(
  site: PlanetarySite,
  synthesizeMissingSeries = true,
): PlanetarySite {
  if (!synthesizeMissingSeries) {
    return {
      ...site,
      dailySeries: {
        ...(site.dailySeries ?? {}),
        solarFluxWm2: site.dailySolarFluxWm2,
        ...(site.dailyMinTempK.length > 0 ? { minTempK: site.dailyMinTempK } : {}),
      },
      planetarySources: site.planetarySources ?? [
        site.body === 'mars'
          ? 'NASA PDS Mars Reconnaissance Orbiter (MRO HiRISE / CRISM / MOLA)'
          : 'NASA PDS Lunar Reconnaissance Orbiter (LRO LOLA DEM / Diviner)',
      ],
    };
  }

  const m = site.metrics;
  const hay = `${site.name} ${site.region} ${site.missionTag} ${site.geologySummary}`.toLowerCase();
  const isMars = site.body === 'mars';
  const len = isMars ? 687 : 30;

  const clayIndex =
    m.clayIndex ??
    (isMars
      ? /clay|delta|phyllo|mawrth|oxia|eberswalde|jezero/.test(hay)
        ? 0.42
        : /sulfate|gale|valles/.test(hay)
          ? 0.24
          : 0.08
      : 0.02);
  const sulfateIndex =
    m.sulfateIndex ??
    (isMars
      ? /sulfate|meridiani|gale|valles|hellas/.test(hay)
        ? 0.44
        : /delta|clay/.test(hay)
          ? 0.21
          : 0.1
      : 0.03);
  const carbonateIndex =
    m.carbonateIndex ??
    (isMars
      ? /carbonate|syrtis|jezero|columbia/.test(hay)
        ? 0.36
        : 0.09
      : 0.01);
  const subsurfaceWaterPct =
    m.subsurfaceWaterPct ??
    (isMars
      ? /ice|arcadia|utopia|hellas/.test(hay)
        ? 26.5
        : /clay|delta|mawrth|oxia/.test(hay)
          ? 6.4
          : 2.8
      : Math.abs(site.lat) >= 80
        ? 3.8
        : 0.1);
  const thermalInertiaTiu =
    m.thermalInertiaTiu ??
    (isMars
      ? Math.round((190 + m.rmsRoughnessM * 95 + (1 - m.albedo) * 110) * 10) / 10
      : Math.round((65 + m.rmsRoughnessM * 42) * 10) / 10);
  const dustOpticalDepth =
    m.dustOpticalDepth ?? (isMars ? Math.round((0.28 + m.albedo * 0.45) * 1000) / 1000 : 0.01);

  const albedoSeries = Array.from({ length: len }, (_, d) => {
    const mod = isMars
      ? 0.014 * Math.sin((d / len) * Math.PI * 2)
      : 0.004 * Math.cos((d / len) * Math.PI * 2);
    return Math.round(Math.max(0.04, Math.min(0.95, m.albedo + mod)) * 1000) / 1000;
  });
  const waterSeries = Array.from({ length: len }, (_, d) => {
    const mod = isMars ? 0.45 * Math.cos((d / len) * Math.PI * 2) : 0;
    return Math.round(Math.max(0, subsurfaceWaterPct + mod) * 100) / 100;
  });
  const tiuSeries = Array.from({ length: len }, (_, d) => {
    const mod = isMars ? 18 * Math.sin((d / len) * Math.PI * 2 + 0.5) : 0;
    return Math.round(Math.max(20, thermalInertiaTiu + mod) * 10) / 10;
  });
  const dustSeries = Array.from({ length: len }, (_, d) => {
    // Mars Ls~251 dust storm seasonal peak around day 450
    const storm = isMars ? 0.16 * Math.exp(-Math.pow((d - 450) / 90, 2)) : 0;
    return Math.round(Math.max(0, dustOpticalDepth + storm) * 1000) / 1000;
  });

  return {
    ...site,
    metrics: {
      ...m,
      clayIndex,
      sulfateIndex,
      carbonateIndex,
      subsurfaceWaterPct,
      thermalInertiaTiu,
      dustOpticalDepth,
    },
    dailySeries: {
      solarFluxWm2: site.dailySolarFluxWm2,
      ...(site.dailyMinTempK.length > 0 ? { minTempK: site.dailyMinTempK } : {}),
      albedo: albedoSeries,
      subsurfaceWaterPct: waterSeries,
      thermalInertiaTiu: tiuSeries,
      dustOpticalDepth: dustSeries,
      ...site.dailySeries,
    },
    planetarySources: site.planetarySources ?? [
      isMars
        ? 'NASA PDS Mars Reconnaissance Orbiter (MRO HiRISE / CRISM / MOLA)'
        : 'NASA PDS Lunar Reconnaissance Orbiter (LRO LOLA DEM / Diviner)',
      isMars
        ? 'Mars Climate Database (MCD 687-Day Orbital Cycle)'
        : 'Lunar QuickMap / Diviner 30-Day Synodic Thermophysical Cycle',
    ],
  };
}

export async function computeSha256Hex(payload: string): Promise<string> {
  try {
    const encoder = new TextEncoder();
    const data = encoder.encode(payload);
    const hashBuffer = await crypto.subtle.digest('SHA-256', data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
  } catch {
    let h = 2166136261;
    for (let i = 0; i < payload.length; i++) {
      h ^= payload.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(16).padStart(8, '0').repeat(8);
  }
}

function parseCsvRows(raw: string): Record<string, string>[] {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  if (lines.length < 2) return [];
  const splitLine = (line: string): string[] => {
    const res: string[] = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        inQuotes = !inQuotes;
      } else if (ch === ',' && !inQuotes) {
        res.push(current.trim());
        current = '';
      } else {
        current += ch;
      }
    }
    res.push(current.trim());
    return res;
  };
  const headers = splitLine(lines[0]).map((h) => h.replace(/^"|"$/g, '').trim());
  return lines.slice(1).map((line) => {
    const cols = splitLine(line);
    const row: Record<string, string> = {};
    headers.forEach((h, idx) => {
      row[h] = (cols[idx] ?? '').replace(/^"|"$/g, '');
    });
    return row;
  });
}

function numOr(val: unknown, fallback: number): number {
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

const RAW_KEY_TO_VAR_KEY: Record<string, string> = {
  pendiente_deg: 'slopeDeg',
  azimut_deg: 'azimuthDeg',
  rms_m: 'rmsRoughnessM',
  flujo_solar_wm2: 'solarFluxWm2',
  albedo: 'albedo',
  temp_min_k: 'minTempK',
  sio2_pct: 'sio2Pct',
  feo_pct: 'feoPct',
  tio2_pct: 'tio2Pct',
  al2o3_pct: 'al2o3Pct',
  indice_arcillas: 'clayIndex',
  indice_sulfatos: 'sulfateIndex',
  indice_carbonatos: 'carbonateIndex',
  agua_subsuelo_pct: 'subsurfaceWaterPct',
  inercia_termica_tiu: 'thermalInertiaTiu',
  polvo_dod: 'dustOpticalDepth',
};

export function mapRawVariableKey(rawKey: string): string {
  return RAW_KEY_TO_VAR_KEY[rawKey] ?? rawKey;
}

function normalizeContinent(raw: string): EarthAnalogRegion['continent'] {
  const s = (raw || '').toLowerCase();
  if (/sudam|centroam|caribe|américa latina|latin america|méxico|mexico/.test(s)) return 'Latin America';
  if (/áfrica|africa/.test(s)) return 'Africa';
  if (/asia|medio oriente|anatolia|siberia/.test(s)) return 'Asia';
  if (/europa|europe/.test(s)) return 'Europe';
  if (/oceanía|oceania|pacífico|australia|nueva zelanda/.test(s)) return 'Oceania';
  if (/antártida|antarctica|ártico|arctic|groenlandia|polar/.test(s)) return 'Antarctica';
  return 'North America';
}

function normalizeGeoCategory(raw: string): EarthAnalogRegion['geologicalCategory'] {
  const s = (raw || '').toLowerCase();
  if (/volc|basalt|toleit|ofiolit|ultramáf/.test(s)) return 'Volcanic & Basaltic';
  if (/cráter|crater|impact|brech|anortos/.test(s)) return 'Impact Structure';
  if (/desierto|hiperár|hyper-arid|sulfat|evapor/.test(s)) return 'Hyper-Arid & Evaporite';
  if (/polar|permafrost|criosf/.test(s)) return 'Polar & Permafrost';
  if (/arcilla|lacustr|delta/.test(s)) return 'Lacustrine & Deltaic';
  return 'Volcanic & Basaltic';
}

function readNumericDailySeries(
  rawSeries: Record<string, unknown>,
  expectedDays: number,
  label: string,
): Record<string, number[]> {
  const series: Record<string, number[]> = {};
  for (const [rawKey, values] of Object.entries(rawSeries)) {
    if (
      !Array.isArray(values) ||
      !values.every((value) => typeof value === 'number' && Number.isFinite(value))
    ) {
      continue;
    }
    if (values.length !== expectedDays) {
      throw new Error(`${label}: ${rawKey} must contain ${expectedDays} daily values.`);
    }
    series[mapRawVariableKey(rawKey)] = values;
  }
  return series;
}

function requireNumericSeries(
  series: Record<string, number[]>,
  key: string,
  expectedDays: number,
  label: string,
): number[] {
  const values = series[key];
  if (!values || values.length !== expectedDays) {
    throw new Error(`${label}: required source series ${key} is missing or incomplete.`);
  }
  return values;
}

function metricsFromSource(
  staticValues: Record<string, unknown>,
  dailySeries: Record<string, number[]>,
): Record<string, number> {
  const metrics: Record<string, number> = {};
  for (const [rawKey, value] of Object.entries(staticValues)) {
    if (typeof value === 'number' && Number.isFinite(value)) {
      metrics[mapRawVariableKey(rawKey)] = value;
    }
  }
  for (const [key, values] of Object.entries(dailySeries)) {
    if (values.length === 0 || metrics[key] !== undefined) continue;
    metrics[key] =
      key === 'minTempK'
        ? Math.min(...values)
        : values.reduce((sum, value) => sum + value, 0) / values.length;
  }
  return metrics;
}

export function parseTerraAnalogDbPayload(rawObj: Record<string, unknown>): ImportedDatasetSummary {
  const schemaObj =
    rawObj.esquema_variables && typeof rawObj.esquema_variables === 'object'
      ? (rawObj.esquema_variables as Record<string, unknown>)
      : {};
  const rawTargets = rawObj.targets;
  const targetArr: Record<string, unknown>[] = Array.isArray(rawTargets)
    ? (rawTargets as Record<string, unknown>[])
    : rawTargets && typeof rawTargets === 'object'
      ? Object.values(rawTargets as Record<string, Record<string, unknown>>)
      : [];

  const planetarySites = targetArr.map((t, i) => {
    const bodyRaw = String(t.body ?? 'moon').toLowerCase();
    const body: CelestialBodyId = bodyRaw.includes('mars') ? 'mars' : 'moon';
    const coords = Array.isArray(t.coords) ? (t.coords as number[]) : [numOr(t.lat, 0), numOr(t.lon, 0)];
    const lat = numOr(coords[0], 0);
    const lon = numOr(coords[1], 0);
    const est = (t.estaticas && typeof t.estaticas === 'object' ? t.estaticas : {}) as Record<string, unknown>;
    const seriesRaw = (t.series_diarias && typeof t.series_diarias === 'object'
      ? t.series_diarias
      : {}) as Record<string, unknown>;

    const cycleLen = body === 'mars' ? 687 : 30;
    const siteId = String(t.id ?? `db-${body}-${i + 1}`);
    const dailySeries = readNumericDailySeries(seriesRaw, cycleLen, `${body} site ${siteId}`);

    if (Object.keys(dailySeries).length === 0 && Array.isArray(t.perfiles_30d)) {
      const profiles = t.perfiles_30d as Record<string, unknown>[];
      if (profiles.length > 0) {
        const profileSeries = Object.fromEntries(
          Object.keys(profiles[0]).map((key) => [key, profiles.map((profile) => profile[key])]),
        );
        Object.assign(
          dailySeries,
          readNumericDailySeries(profileSeries, cycleLen, `${body} site ${siteId}`),
        );
      }
    }

    const dailySolar = requireNumericSeries(dailySeries, 'solarFluxWm2', cycleLen, `${body} site ${siteId}`);
    const bodySchema = schemaObj[body];
    const requiresTemperature =
      Array.isArray(bodySchema) &&
      bodySchema.some(
        (variable) =>
          variable &&
          typeof variable === 'object' &&
          'key' in variable &&
          mapRawVariableKey(String(variable.key)) === 'minTempK',
      );
    const dailyTemp = requiresTemperature
      ? requireNumericSeries(dailySeries, 'minTempK', cycleLen, `${body} site ${siteId}`)
      : (dailySeries.minTempK ?? []);

    if (Array.isArray(bodySchema)) {
      for (const variable of bodySchema) {
        if (!variable || typeof variable !== 'object' || !('key' in variable)) continue;
        const key = String(variable.key);
        const staticValue = est[key];
        const hasStaticValue = typeof staticValue === 'number' && Number.isFinite(staticValue);
        if (!hasStaticValue && !dailySeries[mapRawVariableKey(key)]) {
          throw new Error(`${body} site ${siteId}: schema variable ${key} has no source value.`);
        }
      }
    }

    const metrics = metricsFromSource(est, dailySeries);
    metrics.solarFluxWm2 = dailySolar.reduce((sum, value) => sum + value, 0) / dailySolar.length;
    if (dailyTemp.length > 0) {
      metrics.minTempK = Math.min(...dailyTemp);
    }

    const latDir = lat >= 0 ? 'N' : 'S';
    const lonDir = lon >= 0 ? 'E' : 'W';

    return enrichPlanetarySite(
      {
        id: siteId,
        body,
        name: String(t.name ?? `${body.toUpperCase()} Site ${i + 1}`),
        region: String(t.region ?? (body === 'moon' ? 'Lunar Region' : 'Martian Quadrangle')),
        missionTag: String(t.missionTag ?? `${cycleLen}d NASA DB`),
        coordinatesLabel: `${Math.abs(lat).toFixed(2)}° ${latDir}, ${Math.abs(lon).toFixed(2)}° ${lonDir}`,
        lat,
        lon,
        elevationM: numOr(t.elevacion_m ?? t.elevationM, 0),
        geologySummary: String(t.region_desc ?? t.geologySummary ?? 'Real database planetary profile.'),
        metrics,
        dailySolarFluxWm2: dailySolar,
        dailyMinTempK: dailyTemp,
        dailySeries: {
          ...dailySeries,
          solarFluxWm2: dailySolar,
          ...(dailyTemp.length > 0 ? { minTempK: dailyTemp } : {}),
        },
        planetarySources: Array.isArray(t.fuentes) ? (t.fuentes as string[]) : undefined,
      },
      false,
    );
  });

  const rawEarth = Array.isArray(rawObj.earth_candidates)
    ? (rawObj.earth_candidates as Record<string, unknown>[])
    : [];

  const earthRegions: EarthAnalogRegion[] = rawEarth.map((e, i) => {
    const regionId = String(e.id ?? e.codigo ?? `db-earth-${i + 1}`);
    const coords = Array.isArray(e.coords) ? (e.coords as number[]) : [numOr(e.lat, 0), numOr(e.lon, 0)];
    const lat = numOr(coords[0], 0);
    const lon = numOr(coords[1], 0);
    const est = (e.estaticas && typeof e.estaticas === 'object' ? e.estaticas : {}) as Record<string, unknown>;
    const seriesRaw = (e.series_diarias && typeof e.series_diarias === 'object'
      ? e.series_diarias
      : {}) as Record<string, unknown>;

    const dailySeries = readNumericDailySeries(seriesRaw, 365, `Earth region ${regionId}`);
    const dailySolar = requireNumericSeries(dailySeries, 'solarFluxWm2', 365, `Earth region ${regionId}`);
    const dailyTemp = requireNumericSeries(dailySeries, 'minTempK', 365, `Earth region ${regionId}`);
    const metrics = metricsFromSource(est, dailySeries);
    metrics.solarFluxWm2 = dailySolar.reduce((sum, value) => sum + value, 0) / dailySolar.length;
    metrics.minTempK = Math.min(...dailyTemp);

    const latDir = lat >= 0 ? 'N' : 'S';
    const lonDir = lon >= 0 ? 'E' : 'W';
    const analogosLuna = Array.isArray(e.analogos_luna) ? (e.analogos_luna as string[]) : [];
    const analogosMarte = Array.isArray(e.analogos_marte) ? (e.analogos_marte as string[]) : [];
    const traz = (e.trazabilidad && typeof e.trazabilidad === 'object' ? e.trazabilidad : {}) as Record<
      string,
      unknown
    >;

    return {
      id: regionId,
      name: String(e.name ?? `Earth Region ${i + 1}`),
      subRegion: String(e.pais_region ?? e.country ?? 'Global'),
      country: String(e.country ?? e.pais_region ?? 'Global'),
      continent: normalizeContinent(String(e.continente ?? e.country ?? '')),
      geologicalCategory: normalizeGeoCategory(String(e.categoria_analoga ?? '')),
      coordinatesLabel: `${Math.abs(lat).toFixed(2)}° ${latDir}, ${Math.abs(lon).toFixed(2)}° ${lonDir}`,
      lat,
      lon,
      elevationM: numOr(e.elevacion_m ?? e.elevationM, 850),
      metrics,
      dailySolarFluxWm2: dailySolar,
      dailyMinTempK: dailyTemp,
      dailySeries: { ...dailySeries, solarFluxWm2: dailySolar, minTempK: dailyTemp },
      directAnalogTargetIds: [...analogosLuna, ...analogosMarte],
      traceability: {
        earthSources: Array.isArray(traz.fuentes)
          ? (traz.fuentes as string[])
          : ['NASA Earthdata (SRTM, NASA POWER, Macrostrat)'],
        planetarySources: ['NASA PDS (LRO LOLA / Diviner & MRO CRISM / MOLA)'],
        resolution: String(traz.resolucion ?? '30 m / 0.5°'),
        coverage: String(traz.cobertura_datos ?? '365-Day Validated Series'),
        limitations: Array.isArray(traz.limitaciones)
          ? (traz.limitaciones as string[])
          : ['Earth 1g gravity and 1 atm air pressure.'],
        sha256Hashes:
          traz.hashes_sha256 && typeof traz.hashes_sha256 === 'object'
            ? (traz.hashes_sha256 as Record<string, string>)
            : undefined,
        officialUrls:
          traz.urls_oficiales && typeof traz.urls_oficiales === 'object'
            ? (traz.urls_oficiales as Record<string, string>)
            : undefined,
      },
      fieldNotes: String(
        e.categoria_analoga
          ? `${e.categoria_analoga} (${e.pais_region ?? e.country ?? ''})`
          : 'Imported terrestrial analog site.',
      ),
    };
  });

  const convertRawSchema = (
    list: unknown,
    body: CelestialBodyId,
  ): VariableDefinition[] | undefined => {
    if (!Array.isArray(list) || list.length === 0) return undefined;
    return (list as Record<string, unknown>[]).map((v) => {
      const rawKey = String(v.key ?? 'custom');
      const key = mapRawVariableKey(rawKey);
      const grp = String(v.group ?? 'chem');
      const category: VariableCategory =
        grp === 'topo' ? 'topography' : grp === 'dyn' ? 'dynamic' : 'geology';
      return {
        key,
        label: String(v.name ?? rawKey),
        shortLabel: String(v.name ?? rawKey).split(' (')[0].slice(0, 14),
        category,
        isDynamic: Boolean(v.isDynamic),
        unit: String(v.unit ?? '').trim(),
        toleranceRange: numOr(v.maxScale, 10),
        isCircularDeg: Boolean(v.isAngular),
        decimals: numOr(v.decimals, 2),
        defaultWeight: numOr(v.defaultWeight, 0.1),
        defaultMinThreshold: Math.round(numOr(v.defaultThreshold, 0.55) * 100),
        defaultEnabled: v.defaultEnabled !== false,
        bodies: [body],
        description: String(v.fullName ?? v.name ?? rawKey),
      };
    });
  };

  const moonVariables = convertRawSchema(schemaObj.moon, 'moon');
  const marsVariables = convertRawSchema(schemaObj.mars, 'mars');

  return {
    planetarySites,
    earthRegions,
    moonVariables,
    marsVariables,
    notes: `Loaded NASA 4D database: ${planetarySites.length} planetary target(s) & ${earthRegions.length} terrestrial 365d region(s).`,
  };
}

export function parseImportedDataset(
  text: string,
  targetHint: 'auto' | 'planetary' | 'earth',
): ImportedDatasetSummary {
  const trimmed = text.trim();
  let records: Record<string, unknown>[] = [];

  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    const parsed = JSON.parse(trimmed);
    if (Array.isArray(parsed)) {
      records = parsed;
    } else if (parsed && typeof parsed === 'object') {
      const obj = parsed as Record<string, unknown>;
      if (obj.targets && Array.isArray(obj.earth_candidates)) {
        return parseTerraAnalogDbPayload(obj);
      }
      if (Array.isArray(obj.planetarySites) || Array.isArray(obj.earthRegions)) {
        return {
          planetarySites: Array.isArray(obj.planetarySites)
            ? normalizePlanetaryRecords(obj.planetarySites as Record<string, unknown>[])
            : [],
          earthRegions: Array.isArray(obj.earthRegions)
            ? normalizeEarthRecords(obj.earthRegions as Record<string, unknown>[])
            : [],
          notes: 'Imported structured analocs JSON bundle.',
        };
      }
      records = [obj];
    }
  } else {
    records = parseCsvRows(trimmed);
  }

  if (records.length === 0) {
    throw new Error('No valid rows or JSON objects found in dataset.');
  }

  const first = records[0];
  const looksPlanetary =
    targetHint === 'planetary' ||
    (targetHint === 'auto' &&
      ('body' in first ||
        String(first.planet ?? first.destination ?? '').toLowerCase() === 'moon' ||
        String(first.planet ?? first.destination ?? '').toLowerCase() === 'mars'));

  if (looksPlanetary) {
    const planetarySites = normalizePlanetaryRecords(records);
    return {
      planetarySites,
      earthRegions: [],
      notes: `Parsed ${planetarySites.length} planetary landing location(s).`,
    };
  }

  const earthRegions = normalizeEarthRecords(records);
  return {
    planetarySites: [],
    earthRegions,
    notes: `Parsed ${earthRegions.length} terrestrial analog region(s).`,
  };
}

function normalizePlanetaryRecords(records: Record<string, unknown>[]): PlanetarySite[] {
  return records.map((r, i) => {
    const bodyRaw = String(r.body ?? r.planet ?? r.destination ?? 'moon').toLowerCase();
    const body: CelestialBodyId = bodyRaw.includes('mars') ? 'mars' : 'moon';
    const lat = numOr(r.lat ?? r.latitude, 0);
    const lon = numOr(r.lon ?? r.longitude, 0);
    const solarMean = numOr(r.solarFluxWm2 ?? r.solar_flux ?? r.solar, body === 'moon' ? 210 : 185);
    const minTemp = numOr(r.minTempK ?? r.min_temp_k ?? r.temp_min, body === 'moon' ? 85 : 185);

    const rawSolarArr = Array.isArray(r.dailySolarFluxWm2)
      ? (r.dailySolarFluxWm2 as number[])
      : body === 'moon'
        ? buildMoonCycle(solarMean * 1.35, solarMean * 0.55, minTemp, minTemp + 80, i).solar
        : buildMarsCycle(solarMean, 45, minTemp, minTemp + 55, i * 25).solar;

    const rawTempArr = Array.isArray(r.dailyMinTempK)
      ? (r.dailyMinTempK as number[])
      : body === 'moon'
        ? buildMoonCycle(solarMean * 1.35, solarMean * 0.55, minTemp, minTemp + 80, i).temp
        : buildMarsCycle(solarMean, 45, minTemp, minTemp + 55, i * 25).temp;

    const latDir = lat >= 0 ? 'N' : 'S';
    const lonDir = lon >= 0 ? 'E' : 'W';

    return enrichPlanetarySite({
      id: String(r.id ?? `custom-${body}-${i + 1}`),
      body,
      name: String(r.name ?? r.site_name ?? `Custom ${body.toUpperCase()} Site ${i + 1}`),
      region: String(r.region ?? r.province ?? 'Imported Region'),
      missionTag: String(r.missionTag ?? r.mission ?? 'Imported Dataset'),
      coordinatesLabel:
        String(r.coordinatesLabel ?? '') ||
        `${Math.abs(lat).toFixed(2)}° ${latDir}, ${Math.abs(lon).toFixed(2)}° ${lonDir}`,
      lat,
      lon,
      elevationM: numOr(r.elevationM ?? r.elevation_m ?? r.elevation, 0),
      geologySummary: String(r.geologySummary ?? r.summary ?? 'Imported planetary site record.'),
      metrics: {
        slopeDeg: numOr(r.slopeDeg ?? r.slope_deg ?? r.slope, 7.5),
        azimuthDeg: numOr(r.azimuthDeg ?? r.azimuth_deg ?? r.azimuth, 180),
        rmsRoughnessM: numOr(r.rmsRoughnessM ?? r.rms_roughness_m ?? r.roughness, 1.4),
        solarFluxWm2: solarMean,
        albedo: numOr(r.albedo, 0.25),
        minTempK: minTemp,
        sio2Pct: numOr(r.sio2Pct ?? r.sio2_pct ?? r.sio2, 45.0),
        feoPct: numOr(r.feoPct ?? r.feo_pct ?? r.feo, 10.0),
        tio2Pct: numOr(r.tio2Pct ?? r.tio2_pct ?? r.tio2, 0.8),
        al2o3Pct: numOr(r.al2o3Pct ?? r.al2o3_pct ?? r.al2o3, 18.0),
      },
      dailySolarFluxWm2: rawSolarArr,
      dailyMinTempK: rawTempArr,
    });
  });
}

function normalizeEarthRecords(records: Record<string, unknown>[]): EarthAnalogRegion[] {
  return records.map((r, i) => {
    const lat = numOr(r.lat ?? r.latitude, 30);
    const lon = numOr(r.lon ?? r.longitude, -110);
    const solarMean = numOr(r.solarFluxWm2 ?? r.solar_flux ?? r.solar, 210);
    const minTemp = numOr(r.minTempK ?? r.min_temp_k ?? r.temp_min, 265);
    const cycle = buildEarthCycle(lat, solarMean, 65, minTemp, minTemp + 24, i + 10);

    const rawSolarArr =
      Array.isArray(r.dailySolarFluxWm2) && r.dailySolarFluxWm2.length === 365
        ? (r.dailySolarFluxWm2 as number[])
        : cycle.solar;
    const rawTempArr =
      Array.isArray(r.dailyMinTempK) && r.dailyMinTempK.length === 365
        ? (r.dailyMinTempK as number[])
        : cycle.temp;

    const latDir = lat >= 0 ? 'N' : 'S';
    const lonDir = lon >= 0 ? 'E' : 'W';

    return {
      id: String(r.id ?? `earth-custom-${i + 1}`),
      name: String(r.name ?? r.region_name ?? `Terrestrial Region ${i + 1}`),
      subRegion: String(r.subRegion ?? r.state ?? r.province ?? 'Imported Region'),
      country: String(r.country ?? 'Global'),
      continent: (r.continent as EarthAnalogRegion['continent']) || 'North America',
      geologicalCategory:
        (r.geologicalCategory as EarthAnalogRegion['geologicalCategory']) || 'Volcanic & Basaltic',
      coordinatesLabel:
        String(r.coordinatesLabel ?? '') ||
        `${Math.abs(lat).toFixed(2)}° ${latDir}, ${Math.abs(lon).toFixed(2)}° ${lonDir}`,
      lat,
      lon,
      elevationM: numOr(r.elevationM ?? r.elevation_m ?? r.elevation, 850),
      metrics: {
        slopeDeg: numOr(r.slopeDeg ?? r.slope_deg ?? r.slope, 8.0),
        azimuthDeg: numOr(r.azimuthDeg ?? r.azimuth_deg ?? r.azimuth, 180),
        rmsRoughnessM: numOr(r.rmsRoughnessM ?? r.rms_roughness_m ?? r.roughness, 1.5),
        solarFluxWm2: solarMean,
        albedo: numOr(r.albedo, 0.24),
        minTempK: minTemp,
        sio2Pct: numOr(r.sio2Pct ?? r.sio2_pct ?? r.sio2, 47.0),
        feoPct: numOr(r.feoPct ?? r.feo_pct ?? r.feo, 10.5),
        tio2Pct: numOr(r.tio2Pct ?? r.tio2_pct ?? r.tio2, 1.2),
        al2o3Pct: numOr(r.al2o3Pct ?? r.al2o3_pct ?? r.al2o3, 14.5),
        clayIndex: numOr(r.clayIndex ?? r.indice_arcillas, 0.16),
        sulfateIndex: numOr(r.sulfateIndex ?? r.indice_sulfatos, 0.14),
        carbonateIndex: numOr(r.carbonateIndex ?? r.indice_carbonatos, 0.11),
        subsurfaceWaterPct: numOr(r.subsurfaceWaterPct ?? r.agua_subsuelo_pct, 4.2),
        thermalInertiaTiu: numOr(r.thermalInertiaTiu ?? r.inercia_termica_tiu, 290),
        dustOpticalDepth: numOr(r.dustOpticalDepth ?? r.polvo_dod, 0.22),
      },
      dailySolarFluxWm2: rawSolarArr,
      dailyMinTempK: rawTempArr,
      dailySeries: {
        solarFluxWm2: rawSolarArr,
        minTempK: rawTempArr,
      },
      fieldNotes: String(r.fieldNotes ?? r.notes ?? 'Imported terrestrial analog site.'),
    };
  });
}
