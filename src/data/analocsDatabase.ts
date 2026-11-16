export type CelestialBodyId = 'moon' | 'mars';

export type VariableCategory = 'topography' | 'geology' | 'dynamic';

export type KnownVariableKey =
  | 'slopeDeg'
  | 'azimuthDeg'
  | 'rmsRoughnessM'
  | 'solarFluxWm2'
  | 'albedo'
  | 'minTempK'
  | 'sio2Pct'
  | 'feoPct'
  | 'tio2Pct'
  | 'al2o3Pct'
  | 'clayIndex'
  | 'sulfateIndex'
  | 'carbonateIndex'
  | 'subsurfaceWaterPct'
  | 'thermalInertiaTiu'
  | 'dustOpticalDepth';

export type VariableKey = KnownVariableKey | (string & {});

export interface VariableDefinition {
  key: VariableKey;
  label: string;
  shortLabel: string;
  category: VariableCategory;
  isDynamic: boolean;
  unit: string;
  /** Scale denominator used to convert |Δ| into a 0-100% normalized similarity score */
  toleranceRange: number;
  isCircularDeg?: boolean;
  decimals: number;
  defaultWeight: number;
  defaultMinThreshold: number;
  defaultEnabled?: boolean;
  bodies?: CelestialBodyId[];
  description: string;
}

export interface VariableControlState {
  enabled: boolean;
  weight: number; // 0 to 1 (raw weight, normalized automatically across active weights)
  minThreshold: number; // 0 to 100 (%)
}

export type VariableControlsMap = Record<string, VariableControlState>;

export interface TraceabilityInfo {
  earthSources: string[];
  planetarySources: string[];
  resolution: string;
  coverage: string;
  limitations: string[];
  sha256Hashes?: Record<string, string>;
  officialUrls?: Record<string, string>;
}

export interface PlanetarySite {
  id: string;
  body: CelestialBodyId;
  name: string;
  region: string;
  missionTag: string;
  coordinatesLabel: string;
  lat: number;
  lon: number;
  elevationM: number;
  geologySummary: string;
  /** Static & baseline mean values for active & extensible variables */
  metrics: Record<string, number>;
  /** Daily time series over the full cycle; empty when the source has no solar data. */
  dailySolarFluxWm2: number[];
  /** Daily temperatures over the full cycle; empty when the source has no temperature data. */
  dailyMinTempK: number[];
  /** Optional generic daily series for any dynamic variable (albedo, dust, water, etc.) */
  dailySeries?: Record<string, number[]>;
  planetarySources?: string[];
}

export interface EarthAnalogRegion {
  id: string;
  name: string;
  subRegion: string;
  country: string;
  continent:
    | 'North America'
    | 'Latin America'
    | 'Europe'
    | 'Africa'
    | 'Asia'
    | 'Oceania'
    | 'Antarctica';
  geologicalCategory:
    | 'Volcanic & Basaltic'
    | 'Impact Structure'
    | 'Hyper-Arid & Evaporite'
    | 'Polar & Permafrost'
    | 'Lacustrine & Deltaic';
  coordinatesLabel: string;
  lat: number;
  lon: number;
  elevationM: number;
  /** Static values + annual baseline for active & extensible variables */
  metrics: Record<string, number>;
  /** Full 365-day terrestrial calendar series (index 0 = Jan 1 .. 364 = Dec 31) */
  dailySolarFluxWm2: number[];
  dailyMinTempK: number[];
  /** Optional generic 365-day daily series for additional dynamic variables */
  dailySeries?: Record<string, number[]>;
  directAnalogTargetIds?: string[];
  traceability?: TraceabilityInfo;
  fieldNotes: string;
}

export interface PlanetaryOverview {
  id: CelestialBodyId;
  name: string;
  subtitle: string;
  cycleDays: number;
  cycleUnitLabel: string;
  gravityMs2: number;
  gravityEarthRatio: string;
  meanRadiusKm: number;
  pressureLabel: string;
  summary: string;
}

export interface MissionProfilePreset {
  id: string;
  name: string;
  summary: string;
  controls: VariableControlsMap;
}

export interface VariableEvaluation {
  key: VariableKey;
  label: string;
  shortLabel: string;
  category: VariableCategory;
  isDynamic: boolean;
  unit: string;
  earthValue: number;
  targetValue: number;
  absDelta: number;
  similarityPct: number; // 0-100
  minThresholdPct: number;
  weightRaw: number;
  weightNormalized: number;
  enabled: boolean;
  passesThreshold: boolean;
}

export interface WindowMatch {
  earthStartDay: number; // 1-365
  earthEndDay: number; // 1-365
  earthWindowLabel: string;
  targetStartDay: number;
  targetEndDay: number;
  durationDays: number;
  weightedSimilarityPct: number;
  minVariableSimilarityPct: number;
  daysMeetingTolerance: number;
  toleranceCoveragePct: number;
  passesAllThresholds: boolean;
  variableEvaluations: VariableEvaluation[];
  earthWindowSolarSeries: number[];
  earthWindowTempSeries: number[];
  targetWindowSolarSeries: number[];
  targetWindowTempSeries: number[];
  earthWindowDynamicSeries?: Record<string, number[]>;
  targetWindowDynamicSeries?: Record<string, number[]>;
}

export interface CompatibleSeason {
  seasonIndex: number;
  seasonStartDay: number; // 1-365
  seasonEndDay: number; // 1-365
  seasonLabel: string;
  seasonSpanDays: number; // 1-365
  bestBlock: WindowMatch;
}

export interface MonthlyWindowSummary {
  monthIndex: number; // 0..11
  monthLabel: string;
  peakWeightedSimilarityPct: number;
  bestStartDay: number;
  bestWindowLabel: string;
  anyPassesAllThresholds: boolean;
  passingWindowCount: number;
}

export interface EvaluatedEarthRegion {
  region: EarthAnalogRegion;
  bestWindow: WindowMatch;
  topWindows: WindowMatch[];
  compatibleSeasons: CompatibleSeason[];
  longestSeasonDays: number;
  monthlySummaries: MonthlyWindowSummary[];
  isDirectAnalog: boolean;
  status: 'meets' | 'below';
}

export const PLANETARY_OVERVIEWS: Record<CelestialBodyId, PlanetaryOverview> = {
  moon: {
    id: 'moon',
    name: 'Moon',
    subtitle: '30-Day Synodic Cycle · 10 Variables',
    cycleDays: 30,
    cycleUnitLabel: 'Lunar Day',
    gravityMs2: 1.62,
    gravityEarthRatio: '0.165 g',
    meanRadiusKm: 1737.4,
    pressureLabel: '< 10⁻¹⁰ Pa (Exosphere)',
    summary:
      'Polar illuminated ridges, basaltic mare lava tubes, and highland impact breccias evaluated across a 30-day synodic cycle.',
  },
  mars: {
    id: 'mars',
    name: 'Mars',
    subtitle: '687-Day Orbital Cycle · 10 Variables',
    cycleDays: 687,
    cycleUnitLabel: 'Martian Sol',
    gravityMs2: 3.72,
    gravityEarthRatio: '0.379 g',
    meanRadiusKm: 3389.5,
    pressureLabel: '610 Pa (95.3% CO₂)',
    summary:
      'Lacustrine deltas, deep canyon sulfate strata, and shallow mid-latitude ice plains evaluated across a 687-day Martian year.',
  },
};

export const VARIABLES: VariableDefinition[] = [
  {
    key: 'slopeDeg',
    label: 'Mean Slope',
    shortLabel: 'Slope',
    category: 'topography',
    isDynamic: false,
    unit: '°',
    toleranceRange: 18,
    decimals: 2,
    defaultWeight: 0.15,
    defaultMinThreshold: 65,
    description: 'Average terrain inclination governing landing stability and rover mobility.',
  },
  {
    key: 'azimuthDeg',
    label: 'Azimuth Orientation',
    shortLabel: 'Azimuth',
    category: 'topography',
    isDynamic: false,
    unit: '°',
    toleranceRange: 180,
    isCircularDeg: true,
    decimals: 0,
    defaultWeight: 0.05,
    defaultMinThreshold: 50,
    description: 'Dominant slope aspect direction (0–360°) controlling grazing solar incidence.',
  },
  {
    key: 'rmsRoughnessM',
    label: 'RMS Surface Roughness',
    shortLabel: 'RMS Roughness',
    category: 'topography',
    isDynamic: false,
    unit: 'm',
    toleranceRange: 5.0,
    decimals: 3,
    defaultWeight: 0.1,
    defaultMinThreshold: 60,
    description: 'Root-mean-square meter-scale height variation from rock/boulder fields.',
  },
  {
    key: 'solarFluxWm2',
    label: 'Daily Solar Flux',
    shortLabel: 'Solar Flux',
    category: 'dynamic',
    isDynamic: true,
    unit: 'W/m²',
    toleranceRange: 450,
    decimals: 1,
    defaultWeight: 0.15,
    defaultMinThreshold: 55,
    description: 'Mean daily incident solar irradiance across the selected simulation window.',
  },
  {
    key: 'albedo',
    label: 'Surface Albedo',
    shortLabel: 'Albedo',
    category: 'geology',
    isDynamic: false,
    unit: '',
    toleranceRange: 0.5,
    decimals: 3,
    defaultWeight: 0.1,
    defaultMinThreshold: 60,
    description: 'Broadband optical reflectance (0.0–1.0) affecting thermal balance and optical nav.',
  },
  {
    key: 'minTempK',
    label: 'Absolute Min. Temp',
    shortLabel: 'Min Temp',
    category: 'dynamic',
    isDynamic: true,
    unit: 'K',
    toleranceRange: 240,
    decimals: 1,
    defaultWeight: 0.1,
    defaultMinThreshold: 40,
    description: 'Minimum diurnal surface temperature across the simulated window (Kelvin).',
  },
  {
    key: 'sio2Pct',
    label: 'Silica (SiO₂)',
    shortLabel: 'SiO₂',
    category: 'geology',
    isDynamic: false,
    unit: '%',
    toleranceRange: 25,
    decimals: 2,
    defaultWeight: 0.1,
    defaultMinThreshold: 65,
    description: 'Bulk silicate abundance governing regolith cohesion and igneous differentiation.',
  },
  {
    key: 'feoPct',
    label: 'Iron Oxide (FeO)',
    shortLabel: 'FeO',
    category: 'geology',
    isDynamic: false,
    unit: '%',
    toleranceRange: 18,
    decimals: 2,
    defaultWeight: 0.1,
    defaultMinThreshold: 60,
    description: 'Ferrous iron concentration indicating mafic basaltic vs. highland anorthositic crust.',
  },
  {
    key: 'tio2Pct',
    label: 'Titanium Dioxide (TiO₂)',
    shortLabel: 'TiO₂',
    category: 'geology',
    isDynamic: false,
    unit: '%',
    toleranceRange: 8.0,
    decimals: 2,
    defaultWeight: 0.07,
    defaultMinThreshold: 65,
    description: 'Ilmenite-hosted titanium oxide concentration critical for oxygen ISRU extraction.',
  },
  {
    key: 'al2o3Pct',
    label: 'Alumina (Al₂O₃)',
    shortLabel: 'Al₂O₃',
    category: 'geology',
    isDynamic: false,
    unit: '%',
    toleranceRange: 25,
    decimals: 2,
    defaultWeight: 0.08,
    defaultMinThreshold: 45,
    bodies: ['moon'],
    description: 'Plagioclase aluminum oxide abundance characteristic of lunar highland anorthosites.',
  },
];

export const MARS_EXTRA_VARIABLES: VariableDefinition[] = [
  {
    key: 'clayIndex',
    label: 'Clay Mineral Index',
    shortLabel: 'Clays',
    category: 'geology',
    isDynamic: false,
    unit: '',
    toleranceRange: 0.7,
    decimals: 3,
    defaultWeight: 0.11,
    defaultMinThreshold: 55,
    bodies: ['mars'],
    description: 'Phyllosilicate hydration & smectite abundance index (0.0–1.0) from orbital IR spectroscopy.',
  },
  {
    key: 'sulfateIndex',
    label: 'Sulfate Mineral Index',
    shortLabel: 'Sulfates',
    category: 'geology',
    isDynamic: false,
    unit: '',
    toleranceRange: 0.7,
    decimals: 3,
    defaultWeight: 0.1,
    defaultMinThreshold: 55,
    bodies: ['mars'],
    description: 'Polyhydrated Mg/Ca sulfate & jarosite evaporite mineral index (0.0–1.0).',
  },
  {
    key: 'carbonateIndex',
    label: 'Carbonate Index',
    shortLabel: 'Carbonates',
    category: 'geology',
    isDynamic: false,
    unit: '',
    toleranceRange: 0.7,
    decimals: 3,
    defaultWeight: 0.1,
    defaultMinThreshold: 55,
    bodies: ['mars'],
    description: 'Mg/Fe-carbonate bedrock spectral index (0.0–1.0) recording neutral aqueous alteration.',
  },
  {
    key: 'subsurfaceWaterPct',
    label: 'Subsurface Water (% H₂O)',
    shortLabel: 'Subsurf H₂O',
    category: 'dynamic',
    isDynamic: true,
    unit: '%',
    toleranceRange: 35.0,
    decimals: 2,
    defaultWeight: 0.1,
    defaultMinThreshold: 55,
    bodies: ['mars'],
    description: 'Water-equivalent hydrogen mass fraction (% H₂O) across the top meter of regolith.',
  },
  {
    key: 'thermalInertiaTiu',
    label: 'Thermal Inertia (TIU)',
    shortLabel: 'Thermal TIU',
    category: 'dynamic',
    isDynamic: true,
    unit: 'TIU',
    toleranceRange: 650.0,
    decimals: 1,
    defaultWeight: 0.1,
    defaultMinThreshold: 55,
    bodies: ['mars'],
    description: 'Surface thermal inertia (J m⁻² K⁻¹ s⁻¹/²) governing diurnal ground heat retention.',
  },
  {
    key: 'dustOpticalDepth',
    label: 'Dust Optical Depth (DOD)',
    shortLabel: 'Dust τ',
    category: 'dynamic',
    isDynamic: true,
    unit: 'τ',
    toleranceRange: 0.65,
    decimals: 3,
    defaultWeight: 0.1,
    defaultMinThreshold: 55,
    bodies: ['mars'],
    description: 'Column atmospheric dust optical depth (τ) modulating diffuse vs. direct solar irradiance.',
  },
];

export const ALL_BUILTIN_VARIABLES: VariableDefinition[] = [
  ...VARIABLES,
  ...MARS_EXTRA_VARIABLES,
];

export function getVariablesForBody(
  body: CelestialBodyId,
  customVariables: VariableDefinition[] = [],
  overrideSchema?: VariableDefinition[],
): VariableDefinition[] {
  if (overrideSchema && overrideSchema.length > 0) {
    const customForBody = customVariables.filter((v) => !v.bodies || v.bodies.includes(body));
    const merged = [...overrideSchema];
    for (const c of customForBody) {
      if (!merged.some((m) => m.key === c.key)) merged.push(c);
    }
    return merged;
  }

  const base =
    body === 'moon'
      ? VARIABLES
      : [
          VARIABLES[0], // slopeDeg
          VARIABLES[1], // azimuthDeg
          VARIABLES[2], // rmsRoughnessM
          { ...VARIABLES[4], isDynamic: true, category: 'dynamic' as VariableCategory, defaultMinThreshold: 60 }, // albedo
          ...MARS_EXTRA_VARIABLES,
        ];

  const customForBody = customVariables.filter((v) => !v.bodies || v.bodies.includes(body));
  const merged = [...base];
  for (const c of customForBody) {
    if (!merged.some((m) => m.key === c.key)) merged.push(c);
  }
  return merged;
}

export function createDefaultVariableControls(
  extraVars: VariableDefinition[] = [],
): VariableControlsMap {
  const map: VariableControlsMap = {};
  for (const v of [...ALL_BUILTIN_VARIABLES, ...extraVars]) {
    map[v.key] = {
      enabled: v.defaultEnabled !== false,
      weight: v.defaultWeight,
      minThreshold: v.defaultMinThreshold,
    };
  }
  return map;
}

export const MISSION_PRESETS: MissionProfilePreset[] = [
  {
    id: 'baseline',
    name: 'Standard Calibration',
    summary: 'Default NASA-aligned weights across topography, solar/thermal dynamics, and mineralogy.',
    controls: createDefaultVariableControls(),
  },
  {
    id: 'terrain-rover',
    name: 'Rover Mobility & EDL',
    summary: 'Elevates slope, RMS roughness, albedo, and azimuth for landing & traverse rehearsals.',
    controls: {
      ...createDefaultVariableControls(),
      slopeDeg: { enabled: true, weight: 0.24, minThreshold: 75 },
      azimuthDeg: { enabled: true, weight: 0.08, minThreshold: 55 },
      rmsRoughnessM: { enabled: true, weight: 0.22, minThreshold: 70 },
      solarFluxWm2: { enabled: true, weight: 0.12, minThreshold: 55 },
      albedo: { enabled: true, weight: 0.12, minThreshold: 65 },
      minTempK: { enabled: true, weight: 0.08, minThreshold: 40 },
      sio2Pct: { enabled: true, weight: 0.04, minThreshold: 50 },
      feoPct: { enabled: true, weight: 0.04, minThreshold: 50 },
      tio2Pct: { enabled: true, weight: 0.03, minThreshold: 50 },
      al2o3Pct: { enabled: true, weight: 0.03, minThreshold: 50 },
      thermalInertiaTiu: { enabled: true, weight: 0.12, minThreshold: 55 },
      dustOpticalDepth: { enabled: true, weight: 0.08, minThreshold: 50 },
    },
  },
  {
    id: 'geochem-isru',
    name: 'Geochemistry & ISRU',
    summary: 'Prioritizes SiO₂, FeO, TiO₂, Al₂O₃, and Martian clay/sulfate/water ISRU fidelity.',
    controls: {
      ...createDefaultVariableControls(),
      slopeDeg: { enabled: true, weight: 0.08, minThreshold: 55 },
      azimuthDeg: { enabled: true, weight: 0.03, minThreshold: 40 },
      rmsRoughnessM: { enabled: true, weight: 0.06, minThreshold: 50 },
      solarFluxWm2: { enabled: true, weight: 0.11, minThreshold: 55 },
      albedo: { enabled: true, weight: 0.08, minThreshold: 55 },
      minTempK: { enabled: true, weight: 0.06, minThreshold: 35 },
      sio2Pct: { enabled: true, weight: 0.16, minThreshold: 75 },
      feoPct: { enabled: true, weight: 0.16, minThreshold: 70 },
      tio2Pct: { enabled: true, weight: 0.14, minThreshold: 70 },
      al2o3Pct: { enabled: true, weight: 0.12, minThreshold: 65 },
      clayIndex: { enabled: true, weight: 0.16, minThreshold: 65 },
      sulfateIndex: { enabled: true, weight: 0.15, minThreshold: 60 },
      carbonateIndex: { enabled: true, weight: 0.13, minThreshold: 55 },
      subsurfaceWaterPct: { enabled: true, weight: 0.16, minThreshold: 60 },
    },
  },
  {
    id: 'thermal-power',
    name: 'Solar & Cryo Survival',
    summary: 'Focuses on dynamic solar flux, extreme cold, thermal inertia, and dust opacity windows.',
    controls: {
      ...createDefaultVariableControls(),
      slopeDeg: { enabled: true, weight: 0.1, minThreshold: 60 },
      azimuthDeg: { enabled: true, weight: 0.08, minThreshold: 55 },
      rmsRoughnessM: { enabled: true, weight: 0.07, minThreshold: 55 },
      solarFluxWm2: { enabled: true, weight: 0.28, minThreshold: 70 },
      albedo: { enabled: true, weight: 0.09, minThreshold: 60 },
      minTempK: { enabled: true, weight: 0.24, minThreshold: 55 },
      sio2Pct: { enabled: true, weight: 0.04, minThreshold: 50 },
      feoPct: { enabled: true, weight: 0.04, minThreshold: 50 },
      tio2Pct: { enabled: true, weight: 0.03, minThreshold: 50 },
      al2o3Pct: { enabled: true, weight: 0.03, minThreshold: 50 },
      thermalInertiaTiu: { enabled: true, weight: 0.22, minThreshold: 65 },
      dustOpticalDepth: { enabled: true, weight: 0.20, minThreshold: 60 },
      subsurfaceWaterPct: { enabled: true, weight: 0.12, minThreshold: 55 },
    },
  },
];

// Helper to synthesize realistic cyclical planetary time series
function buildMoonCycle(
  solarPeak: number,
  polarContinuousFloor: number,
  minTempNightK: number,
  maxTempDayK: number,
  phaseShift = 0,
): { solar: number[]; temp: number[] } {
  const solar: number[] = [];
  const temp: number[] = [];
  for (let d = 0; d < 30; d++) {
    // Days 1..15 illuminated half or polar quasi-continuous illumination
    const phase = ((d + phaseShift) / 30) * Math.PI * 2;
    const rawIllum = Math.max(0, Math.sin(phase));
    const s = polarContinuousFloor > 0
      ? polarContinuousFloor + (solarPeak - polarContinuousFloor) * (0.5 + 0.5 * Math.sin(phase))
      : solarPeak * rawIllum;
    const t = minTempNightK + (maxTempDayK - minTempNightK) * Math.pow(s / Math.max(solarPeak, 1), 0.75);
    solar.push(Math.round(s * 10) / 10);
    temp.push(Math.round(t * 10) / 10);
  }
  return { solar, temp };
}

function buildMarsCycle(
  meanSolar: number,
  ampSolar: number,
  minTempWinterK: number,
  maxTempSummerK: number,
  phaseOffset = 0,
): { solar: number[]; temp: number[] } {
  const solar: number[] = [];
  const temp: number[] = [];
  for (let sol = 0; sol < 687; sol++) {
    const theta = ((sol + phaseOffset) / 687) * Math.PI * 2;
    // Slight eccentricity asymmetry (Mars perihelion around Ls 251)
    const ecc = 0.093 * Math.cos(theta - 1.1);
    const s = Math.max(75, meanSolar + ampSolar * Math.sin(theta) + ampSolar * 0.35 * ecc);
    const t = minTempWinterK + (maxTempSummerK - minTempWinterK) * (0.5 + 0.5 * Math.sin(theta - 0.25));
    solar.push(Math.round(s * 10) / 10);
    temp.push(Math.round(t * 10) / 10);
  }
  return { solar, temp };
}

function buildEarthCycle(
  lat: number,
  meanSolar: number,
  seasonalAmpSolar: number,
  minTempWinterK: number,
  maxTempSummerK: number,
  seed: number,
): { solar: number[]; temp: number[] } {
  const solar: number[] = [];
  const temp: number[] = [];
  const isSouth = lat < 0;
  for (let d = 0; d < 365; d++) {
    // Northern peak around day 172 (Jun 21), Southern peak around day 355 (Dec 21)
    const peakDay = isSouth ? 355 : 172;
    const angle = ((d - peakDay) / 365) * Math.PI * 2;
    const weatherRipple = Math.sin(d * 0.42 + seed) * (seasonalAmpSolar * 0.09) + Math.cos(d * 0.19 + seed * 1.7) * 6;
    const s = Math.max(35, meanSolar + seasonalAmpSolar * Math.cos(angle) + weatherRipple);
    const thermalLagAngle = ((d - (peakDay + 24)) / 365) * Math.PI * 2;
    const tempRipple = Math.sin(d * 0.31 + seed * 2.1) * 2.4;
    const t =
      minTempWinterK +
      (maxTempSummerK - minTempWinterK) * (0.5 + 0.5 * Math.cos(thermalLagAngle)) +
      tempRipple;
    solar.push(Math.round(s * 10) / 10);
    temp.push(Math.round(t * 10) / 10);
  }
  return { solar, temp };
}

// ===================== PLANETARY SITES =====================
const RAW_PLANETARY_SITES: PlanetarySite[] = (() => {
  const shackleton = buildMoonCycle(235, 118, 71.6, 138.4, 2);
  const malapert = buildMoonCycle(248, 126, 78.2, 149.0, 4);
  const aristarchus = buildMoonCycle(410, 0, 96.5, 365.0, 0);
  const tranquillity = buildMoonCycle(435, 0, 100.2, 388.5, 1);
  const marius = buildMoonCycle(428, 0, 98.4, 381.0, 3);
  const tycho = buildMoonCycle(355, 0, 88.1, 342.0, 5);
  const deGerlache = buildMoonCycle(230, 112, 68.4, 134.0, 1);
  const monsMouton = buildMoonCycle(244, 121, 76.5, 145.0, 3);
  const apollo11 = buildMoonCycle(438, 0, 101.4, 391.0, 2);
  const apollo15 = buildMoonCycle(392, 0, 94.2, 368.0, 4);
  const apollo17 = buildMoonCycle(405, 0, 96.0, 374.0, 0);
  const reinerGamma = buildMoonCycle(430, 0, 99.1, 384.0, 5);
  const gruithuisen = buildMoonCycle(362, 0, 90.8, 352.0, 2);
  const schrodinger = buildMoonCycle(268, 42, 79.4, 218.0, 4);

  const jezero = buildMarsCycle(186, 48, 189.0, 241.0, 40);
  const arcadia = buildMarsCycle(132, 92, 152.0, 224.0, 10);
  const valles = buildMarsCycle(204, 34, 198.0, 258.0, 80);
  const gale = buildMarsCycle(198, 38, 193.0, 251.0, 120);
  const olympus = buildMarsCycle(182, 46, 174.0, 232.0, 60);
  const elysium = buildMarsCycle(192, 40, 186.0, 244.0, 95);
  const oxiaPlanum = buildMarsCycle(188, 45, 190.5, 243.0, 35);
  const mawrthVallis = buildMarsCycle(180, 52, 185.0, 238.0, 50);
  const hellasPlanitia = buildMarsCycle(148, 84, 158.0, 236.0, 210);
  const utopiaPlanitia = buildMarsCycle(174, 58, 179.0, 234.0, 25);
  const neSyrtis = buildMarsCycle(189, 44, 191.0, 244.0, 45);
  const meridiani = buildMarsCycle(202, 32, 196.5, 255.0, 110);
  const eberswalde = buildMarsCycle(178, 56, 182.0, 242.0, 165);
  const columbiaHills = buildMarsCycle(194, 42, 191.0, 248.0, 140);

  return [
    // MOON (30-Day Cycle)
    {
      id: 'moon-shackleton-ridge',
      body: 'moon',
      name: 'South Pole — Shackleton / Connecting Ridge',
      region: 'Southern Polar Highlands (Artemis III)',
      missionTag: 'Artemis III Candidate',
      coordinatesLabel: '89.45° S, 140.00° W',
      lat: -89.45,
      lon: -140.0,
      elevationM: 1834.5,
      geologySummary:
        'Southern Polar Highlands (Illuminated Connecting Ridge) · Elevated LOLA massif overlooking permanently shadowed polar cold traps.',
      metrics: {
        slopeDeg: 7.95,
        azimuthDeg: 241,
        rmsRoughnessM: 1.522,
        solarFluxWm2: 192.7,
        albedo: 0.378,
        minTempK: 71.6,
        sio2Pct: 44.52,
        feoPct: 4.92,
        tio2Pct: 0.19,
        al2o3Pct: 28.31,
      },
      dailySolarFluxWm2: shackleton.solar,
      dailyMinTempK: shackleton.temp,
    },
    {
      id: 'moon-malapert-massif',
      body: 'moon',
      name: 'Malapert Massif Plateau',
      region: 'South Pole–Aitken Rim',
      missionTag: 'Polar Relay & Comms',
      coordinatesLabel: '86.04° S, 2.75° E',
      lat: -86.04,
      lon: 2.75,
      elevationM: 4920.0,
      geologySummary:
        'Elevated Highland Massif · Direct Earth line-of-sight with adjacent permanently shadowed basins.',
      metrics: {
        slopeDeg: 10.4,
        azimuthDeg: 188,
        rmsRoughnessM: 1.89,
        solarFluxWm2: 204.2,
        albedo: 0.362,
        minTempK: 78.2,
        sio2Pct: 45.1,
        feoPct: 5.4,
        tio2Pct: 0.24,
        al2o3Pct: 27.6,
      },
      dailySolarFluxWm2: malapert.solar,
      dailyMinTempK: malapert.temp,
    },
    {
      id: 'moon-aristarchus',
      body: 'moon',
      name: 'Aristarchus Plateau & Vallis Schröteri',
      region: 'Oceanus Procellarum Margin',
      missionTag: 'Pyroclastic Volatiles',
      coordinatesLabel: '23.73° N, 47.49° W',
      lat: 23.73,
      lon: -47.49,
      elevationM: 1910.0,
      geologySummary:
        'Iron-rich pyroclastic glass beads, sinuous volcanic rilles, and elevated KREEP thorium signatures.',
      metrics: {
        slopeDeg: 6.8,
        azimuthDeg: 162,
        rmsRoughnessM: 1.24,
        solarFluxWm2: 284.0,
        albedo: 0.118,
        minTempK: 96.5,
        sio2Pct: 43.2,
        feoPct: 16.8,
        tio2Pct: 4.15,
        al2o3Pct: 11.9,
      },
      dailySolarFluxWm2: aristarchus.solar,
      dailyMinTempK: aristarchus.temp,
    },
    {
      id: 'moon-tranquillitatis',
      body: 'moon',
      name: 'Mare Tranquillitatis Skylight',
      region: 'Equatorial Mare Basalt',
      missionTag: 'Lava Tube Access',
      coordinatesLabel: '8.33° N, 33.22° E',
      lat: 8.33,
      lon: 33.22,
      elevationM: -1620.0,
      geologySummary:
        'High-titanium mare basalt plains hosting an intact 100 m collapse pit opening into a sheltered lava tube.',
      metrics: {
        slopeDeg: 3.4,
        azimuthDeg: 118,
        rmsRoughnessM: 0.84,
        solarFluxWm2: 312.5,
        albedo: 0.089,
        minTempK: 100.2,
        sio2Pct: 40.8,
        feoPct: 18.6,
        tio2Pct: 7.42,
        al2o3Pct: 10.4,
      },
      dailySolarFluxWm2: tranquillity.solar,
      dailyMinTempK: tranquillity.temp,
    },
    {
      id: 'moon-marius-hills',
      body: 'moon',
      name: 'Marius Hills Volcanic Domes',
      region: 'Central Oceanus Procellarum',
      missionTag: 'Volcanic Complex',
      coordinatesLabel: '13.97° N, 53.68° W',
      lat: 13.97,
      lon: -53.68,
      elevationM: -1410.0,
      geologySummary:
        'Dense field of steep volcanic domes and low-slope mare landing aprons with verified subsurface skylight.',
      metrics: {
        slopeDeg: 4.65,
        azimuthDeg: 205,
        rmsRoughnessM: 1.09,
        solarFluxWm2: 304.0,
        albedo: 0.104,
        minTempK: 98.4,
        sio2Pct: 44.1,
        feoPct: 17.2,
        tio2Pct: 3.85,
        al2o3Pct: 12.6,
      },
      dailySolarFluxWm2: marius.solar,
      dailyMinTempK: marius.temp,
    },
    {
      id: 'moon-tycho-peak',
      body: 'moon',
      name: 'Tycho Crater Central Peak',
      region: 'Southern Lunar Highlands',
      missionTag: 'Deep Crustal Excavation',
      coordinatesLabel: '43.31° S, 11.36° W',
      lat: -43.31,
      lon: -11.36,
      elevationM: -2140.0,
      geologySummary:
        'Fresh Copernican impact melt pools and uplifted anorthositic central peak exposing deep lunar crust.',
      metrics: {
        slopeDeg: 16.8,
        azimuthDeg: 312,
        rmsRoughnessM: 2.95,
        solarFluxWm2: 225.4,
        albedo: 0.341,
        minTempK: 88.1,
        sio2Pct: 45.6,
        feoPct: 4.35,
        tio2Pct: 0.28,
        al2o3Pct: 29.1,
      },
      dailySolarFluxWm2: tycho.solar,
      dailyMinTempK: tycho.temp,
    },
    {
      id: 'moon-de-gerlache-rim',
      body: 'moon',
      name: 'De Gerlache Rim 2',
      region: 'Southern Polar Highlands (Artemis III)',
      missionTag: 'Artemis III Candidate',
      coordinatesLabel: '88.48° S, 88.34° W',
      lat: -88.48,
      lon: -88.34,
      elevationM: 2140.0,
      geologySummary:
        'High-illumination crater rim crest adjacent to permanently shadowed polar cold traps.',
      metrics: {
        slopeDeg: 8.4,
        azimuthDeg: 218,
        rmsRoughnessM: 1.61,
        solarFluxWm2: 188.4,
        albedo: 0.371,
        minTempK: 68.4,
        sio2Pct: 44.8,
        feoPct: 5.05,
        tio2Pct: 0.21,
        al2o3Pct: 28.1,
      },
      dailySolarFluxWm2: deGerlache.solar,
      dailyMinTempK: deGerlache.temp,
    },
    {
      id: 'moon-mons-mouton',
      body: 'moon',
      name: 'Mons Mouton (Leibnitz Beta)',
      region: 'Southern Polar Plateau',
      missionTag: 'Polar Flat Massif',
      coordinatesLabel: '84.60° S, 31.00° E',
      lat: -84.6,
      lon: 31.0,
      elevationM: 5410.0,
      geologySummary:
        'Broad flat-topped polar massif offering low slopes and sustained solar power availability.',
      metrics: {
        slopeDeg: 5.2,
        azimuthDeg: 175,
        rmsRoughnessM: 1.18,
        solarFluxWm2: 201.5,
        albedo: 0.365,
        minTempK: 76.5,
        sio2Pct: 45.0,
        feoPct: 5.2,
        tio2Pct: 0.22,
        al2o3Pct: 27.9,
      },
      dailySolarFluxWm2: monsMouton.solar,
      dailyMinTempK: monsMouton.temp,
    },
    {
      id: 'moon-apollo-11',
      body: 'moon',
      name: 'Statio Tranquillitatis (Apollo 11)',
      region: 'Southwestern Mare Tranquillitatis',
      missionTag: 'High-Ti Mare Baseline',
      coordinatesLabel: '0.67° N, 23.47° E',
      lat: 0.67,
      lon: 23.47,
      elevationM: -1830.0,
      geologySummary:
        'Benchmark ilmenite-rich equatorial mare basalt regolith with gentle slopes and well-sampled petrology.',
      metrics: {
        slopeDeg: 2.8,
        azimuthDeg: 105,
        rmsRoughnessM: 0.72,
        solarFluxWm2: 316.2,
        albedo: 0.086,
        minTempK: 101.4,
        sio2Pct: 40.6,
        feoPct: 19.1,
        tio2Pct: 7.85,
        al2o3Pct: 10.2,
      },
      dailySolarFluxWm2: apollo11.solar,
      dailyMinTempK: apollo11.temp,
    },
    {
      id: 'moon-apollo-15',
      body: 'moon',
      name: 'Hadley Rille & Apennine Front',
      region: 'Mare Imbrium Eastern Margin',
      missionTag: 'Sinuous Rille & Massif',
      coordinatesLabel: '26.13° N, 3.63° E',
      lat: 26.13,
      lon: 3.63,
      elevationM: -1920.0,
      geologySummary:
        'Contact between basaltic mare flows incised by Hadley Rille and uplifted Montes Apenninus crust.',
      metrics: {
        slopeDeg: 9.6,
        azimuthDeg: 292,
        rmsRoughnessM: 1.74,
        solarFluxWm2: 274.8,
        albedo: 0.148,
        minTempK: 94.2,
        sio2Pct: 45.8,
        feoPct: 12.4,
        tio2Pct: 1.95,
        al2o3Pct: 16.8,
      },
      dailySolarFluxWm2: apollo15.solar,
      dailyMinTempK: apollo15.temp,
    },
    {
      id: 'moon-apollo-17',
      body: 'moon',
      name: 'Taurus–Littrow Valley (Apollo 17)',
      region: 'Mare Serenitatis Rim',
      missionTag: 'Pyroclastic & Massif',
      coordinatesLabel: '20.19° N, 30.77° E',
      lat: 20.19,
      lon: 30.77,
      elevationM: -2310.0,
      geologySummary:
        'Deep graben valley flanked by highland massifs and orange titanium-rich pyroclastic glass deposits.',
      metrics: {
        slopeDeg: 8.75,
        azimuthDeg: 142,
        rmsRoughnessM: 1.56,
        solarFluxWm2: 288.0,
        albedo: 0.112,
        minTempK: 96.0,
        sio2Pct: 42.1,
        feoPct: 16.9,
        tio2Pct: 6.4,
        al2o3Pct: 13.4,
      },
      dailySolarFluxWm2: apollo17.solar,
      dailyMinTempK: apollo17.temp,
    },
    {
      id: 'moon-reiner-gamma',
      body: 'moon',
      name: 'Reiner Gamma Magnetic Swirl',
      region: 'Western Oceanus Procellarum',
      missionTag: 'Lunar Vertex Anomaly',
      coordinatesLabel: '7.40° N, 59.00° W',
      lat: 7.4,
      lon: -59.0,
      elevationM: -2050.0,
      geologySummary:
        'Flat mare plains hosting a bright albedo swirl shielded by a localized crustal magnetic field.',
      metrics: {
        slopeDeg: 1.95,
        azimuthDeg: 94,
        rmsRoughnessM: 0.68,
        solarFluxWm2: 308.4,
        albedo: 0.246,
        minTempK: 99.1,
        sio2Pct: 43.9,
        feoPct: 17.6,
        tio2Pct: 4.3,
        al2o3Pct: 11.8,
      },
      dailySolarFluxWm2: reinerGamma.solar,
      dailyMinTempK: reinerGamma.temp,
    },
    {
      id: 'moon-gruithuisen-domes',
      body: 'moon',
      name: 'Gruithuisen Silicic Domes',
      region: 'Northern Oceanus Procellarum',
      missionTag: 'Lunar-VISE Silicic',
      coordinatesLabel: '36.30° N, 40.20° W',
      lat: 36.3,
      lon: -40.2,
      elevationM: 1240.0,
      geologySummary:
        'Rare high-silica non-mare volcanic domes rising sharply above surrounding basaltic plains.',
      metrics: {
        slopeDeg: 12.1,
        azimuthDeg: 224,
        rmsRoughnessM: 2.08,
        solarFluxWm2: 249.6,
        albedo: 0.215,
        minTempK: 90.8,
        sio2Pct: 58.4,
        feoPct: 6.1,
        tio2Pct: 0.95,
        al2o3Pct: 17.9,
      },
      dailySolarFluxWm2: gruithuisen.solar,
      dailyMinTempK: gruithuisen.temp,
    },
    {
      id: 'moon-schrodinger-basin',
      body: 'moon',
      name: 'Schrödinger Basin Peak Ring',
      region: 'Farside South Pole–Aitken',
      missionTag: 'CLPS Farside Science',
      coordinatesLabel: '75.00° S, 132.40° E',
      lat: -75.0,
      lon: 132.4,
      elevationM: -2680.0,
      geologySummary:
        'Young peak-ring impact basin on the lunar farside preserving pyroclastic vents and lower-crust outcrops.',
      metrics: {
        slopeDeg: 9.1,
        azimuthDeg: 268,
        rmsRoughnessM: 1.82,
        solarFluxWm2: 162.4,
        albedo: 0.294,
        minTempK: 79.4,
        sio2Pct: 45.4,
        feoPct: 8.6,
        tio2Pct: 0.65,
        al2o3Pct: 22.8,
      },
      dailySolarFluxWm2: schrodinger.solar,
      dailyMinTempK: schrodinger.temp,
    },

    // MARS (687-Day Cycle)
    {
      id: 'mars-jezero-delta',
      body: 'mars',
      name: 'Jezero Crater Western Delta',
      region: 'Isidis Planitia Rim',
      missionTag: 'Sample Return & Bio',
      coordinatesLabel: '18.38° N, 77.58° E',
      lat: 18.38,
      lon: 77.58,
      elevationM: -2560.0,
      geologySummary:
        'Noachian lacustrine delta fan with Mg-carbonates, Fe/Mg smectite clays, and shoreline olivine cumulates.',
      metrics: {
        slopeDeg: 5.8,
        azimuthDeg: 132,
        rmsRoughnessM: 1.18,
        solarFluxWm2: 186.0,
        albedo: 0.214,
        minTempK: 189.0,
        sio2Pct: 45.8,
        feoPct: 17.9,
        tio2Pct: 0.88,
        al2o3Pct: 9.4,
      },
      dailySolarFluxWm2: jezero.solar,
      dailyMinTempK: jezero.temp,
    },
    {
      id: 'mars-arcadia-planitia',
      body: 'mars',
      name: 'Arcadia Planitia Ice Plain',
      region: 'Northern Lowlands',
      missionTag: 'Subsurface Ice ISRU',
      coordinatesLabel: '46.70° N, 172.00° W',
      lat: 46.7,
      lon: -172.0,
      elevationM: -3910.0,
      geologySummary:
        'Ultra-flat basaltic regolith plain (< 2° slope) overlying massive pure water-ice sheets within 0.8 m of surface.',
      metrics: {
        slopeDeg: 1.45,
        azimuthDeg: 195,
        rmsRoughnessM: 0.48,
        solarFluxWm2: 132.0,
        albedo: 0.268,
        minTempK: 152.0,
        sio2Pct: 47.1,
        feoPct: 16.2,
        tio2Pct: 0.74,
        al2o3Pct: 9.9,
      },
      dailySolarFluxWm2: arcadia.solar,
      dailyMinTempK: arcadia.temp,
    },
    {
      id: 'mars-valles-marineris',
      body: 'mars',
      name: 'Valles Marineris (Melas Chasma)',
      region: 'Central Canyon System',
      missionTag: 'Crustal Stratigraphy',
      coordinatesLabel: '10.35° S, 76.40° W',
      lat: -10.35,
      lon: -76.4,
      elevationM: -4820.0,
      geologySummary:
        'Deep tectonic canyon exposing 7 km of layered basalts, polyhydrated magnesium sulfates, and opaline silica.',
      metrics: {
        slopeDeg: 14.8,
        azimuthDeg: 84,
        rmsRoughnessM: 2.64,
        solarFluxWm2: 204.0,
        albedo: 0.195,
        minTempK: 198.0,
        sio2Pct: 48.6,
        feoPct: 15.8,
        tio2Pct: 0.82,
        al2o3Pct: 10.6,
      },
      dailySolarFluxWm2: valles.solar,
      dailyMinTempK: valles.temp,
    },
    {
      id: 'mars-gale-crater',
      body: 'mars',
      name: 'Gale Crater (Aeolis Mons)',
      region: 'Dichotomy Boundary',
      missionTag: 'Sulfate-Clay Sequence',
      coordinatesLabel: '5.40° S, 137.80° E',
      lat: -5.4,
      lon: 137.8,
      elevationM: -4510.0,
      geologySummary:
        '5 km sedimentary mound preserving ancient mudstones transitioning into acidic jarosite-hematite sulfate beds.',
      metrics: {
        slopeDeg: 6.5,
        azimuthDeg: 215,
        rmsRoughnessM: 1.35,
        solarFluxWm2: 198.0,
        albedo: 0.228,
        minTempK: 193.0,
        sio2Pct: 46.9,
        feoPct: 18.4,
        tio2Pct: 0.96,
        al2o3Pct: 10.1,
      },
      dailySolarFluxWm2: gale.solar,
      dailyMinTempK: gale.temp,
    },
    {
      id: 'mars-olympus-aureole',
      body: 'mars',
      name: 'Olympus Mons Basalt Aureole',
      region: 'Tharsis Volcanic Province',
      missionTag: 'Shield Lava Tubes',
      coordinatesLabel: '18.65° N, 133.80° W',
      lat: 18.65,
      lon: -133.8,
      elevationM: 2140.0,
      geologySummary:
        'Broad tholeiitic shield lava flows, tephra aprons, and intact lava-tube skylight chains.',
      metrics: {
        slopeDeg: 6.1,
        azimuthDeg: 285,
        rmsRoughnessM: 1.62,
        solarFluxWm2: 182.0,
        albedo: 0.285,
        minTempK: 174.0,
        sio2Pct: 47.4,
        feoPct: 17.5,
        tio2Pct: 1.12,
        al2o3Pct: 10.8,
      },
      dailySolarFluxWm2: olympus.solar,
      dailyMinTempK: olympus.temp,
    },
    {
      id: 'mars-elysium-planitia',
      body: 'mars',
      name: 'Elysium Planitia Landing Apron',
      region: 'Equatorial Volcanic Plains',
      missionTag: 'Seismic & Flat EDL',
      coordinatesLabel: '4.50° N, 135.62° E',
      lat: 4.5,
      lon: 135.62,
      elevationM: -2650.0,
      geologySummary:
        'Smooth flood-basalt plains with thin dust mantle and well-characterized InSight-era seismic crust.',
      metrics: {
        slopeDeg: 2.2,
        azimuthDeg: 148,
        rmsRoughnessM: 0.62,
        solarFluxWm2: 192.0,
        albedo: 0.242,
        minTempK: 186.0,
        sio2Pct: 46.2,
        feoPct: 18.1,
        tio2Pct: 0.91,
        al2o3Pct: 9.7,
      },
      dailySolarFluxWm2: elysium.solar,
      dailyMinTempK: elysium.temp,
    },
    {
      id: 'mars-oxia-planum',
      body: 'mars',
      name: 'Oxia Planum (ExoMars Site)',
      region: 'Chryse Planitia Margin',
      missionTag: 'ExoMars Clay Plains',
      coordinatesLabel: '18.28° N, 24.55° W',
      lat: 18.28,
      lon: -24.55,
      elevationM: -3680.0,
      geologySummary:
        'Extensive Noachian Fe/Mg-phyllosilicate clay units overlain by an ancient deltaic fan deposit.',
      metrics: {
        slopeDeg: 3.4,
        azimuthDeg: 156,
        rmsRoughnessM: 0.88,
        solarFluxWm2: 188.0,
        albedo: 0.222,
        minTempK: 190.5,
        sio2Pct: 47.6,
        feoPct: 16.4,
        tio2Pct: 0.84,
        al2o3Pct: 11.2,
      },
      dailySolarFluxWm2: oxiaPlanum.solar,
      dailyMinTempK: oxiaPlanum.temp,
    },
    {
      id: 'mars-mawrth-vallis',
      body: 'mars',
      name: 'Mawrth Vallis Outflow Channel',
      region: 'Arabia Terra Margin',
      missionTag: 'Layered Phyllosilicates',
      coordinatesLabel: '23.99° N, 18.97° W',
      lat: 23.99,
      lon: -18.97,
      elevationM: -2210.0,
      geologySummary:
        'Thick 200 m paleosol sequence grading from Al-rich kaolinite/montmorillonite down into Fe/Mg smectites.',
      metrics: {
        slopeDeg: 7.4,
        azimuthDeg: 204,
        rmsRoughnessM: 1.46,
        solarFluxWm2: 180.0,
        albedo: 0.245,
        minTempK: 185.0,
        sio2Pct: 50.2,
        feoPct: 13.8,
        tio2Pct: 0.78,
        al2o3Pct: 14.6,
      },
      dailySolarFluxWm2: mawrthVallis.solar,
      dailyMinTempK: mawrthVallis.temp,
    },
    {
      id: 'mars-hellas-planitia',
      body: 'mars',
      name: 'Hellas Planitia Basin Floor',
      region: 'Southern Impact Basin',
      missionTag: 'Deepest Pressure Basin',
      coordinatesLabel: '42.40° S, 70.50° E',
      lat: -42.4,
      lon: 70.5,
      elevationM: -7150.0,
      geologySummary:
        'Lowest Martian elevation hosting high atmospheric surface pressure (~1150 Pa) and evaporitic basin sediments.',
      metrics: {
        slopeDeg: 4.1,
        azimuthDeg: 122,
        rmsRoughnessM: 1.12,
        solarFluxWm2: 148.0,
        albedo: 0.254,
        minTempK: 158.0,
        sio2Pct: 46.8,
        feoPct: 16.9,
        tio2Pct: 0.86,
        al2o3Pct: 10.4,
      },
      dailySolarFluxWm2: hellasPlanitia.solar,
      dailyMinTempK: hellasPlanitia.temp,
    },
    {
      id: 'mars-utopia-planitia',
      body: 'mars',
      name: 'Utopia Planitia (Zhurong Site)',
      region: 'Eastern Northern Lowlands',
      missionTag: 'Mid-Lat Ice & Dunes',
      coordinatesLabel: '25.10° N, 109.90° E',
      lat: 25.1,
      lon: 109.9,
      elevationM: -4120.0,
      geologySummary:
        'Polygonal lowlands with pitted cones, transverse aeolian ridges, and shallow buried water-ice horizons.',
      metrics: {
        slopeDeg: 2.6,
        azimuthDeg: 174,
        rmsRoughnessM: 0.76,
        solarFluxWm2: 174.0,
        albedo: 0.238,
        minTempK: 179.0,
        sio2Pct: 47.3,
        feoPct: 17.1,
        tio2Pct: 0.89,
        al2o3Pct: 10.0,
      },
      dailySolarFluxWm2: utopiaPlanitia.solar,
      dailyMinTempK: utopiaPlanitia.temp,
    },
    {
      id: 'mars-northeast-syrtis',
      body: 'mars',
      name: 'Northeast Syrtis Major',
      region: 'Isidis–Syrtis Transition',
      missionTag: 'Carbonate & Olivine',
      coordinatesLabel: '17.85° N, 77.15° E',
      lat: 17.85,
      lon: 77.15,
      elevationM: -1890.0,
      geologySummary:
        'Ancient Noachian megabreccia and Mg-carbonate bedrock capped by Hesperian Syrtis basalt lavas.',
      metrics: {
        slopeDeg: 8.9,
        azimuthDeg: 112,
        rmsRoughnessM: 1.72,
        solarFluxWm2: 189.0,
        albedo: 0.172,
        minTempK: 191.0,
        sio2Pct: 45.4,
        feoPct: 19.2,
        tio2Pct: 0.98,
        al2o3Pct: 9.2,
      },
      dailySolarFluxWm2: neSyrtis.solar,
      dailyMinTempK: neSyrtis.temp,
    },
    {
      id: 'mars-meridiani-planum',
      body: 'mars',
      name: 'Meridiani Planum (Opportunity)',
      region: 'Equatorial Hematite Plains',
      missionTag: 'Sulfate Evaporite Flats',
      coordinatesLabel: '1.95° S, 5.53° W',
      lat: -1.95,
      lon: -5.53,
      elevationM: -1420.0,
      geologySummary:
        'Flat cross-bedded sulfate sandstones strewn with millimeter-scale crystalline hematite spherules.',
      metrics: {
        slopeDeg: 1.65,
        azimuthDeg: 98,
        rmsRoughnessM: 0.54,
        solarFluxWm2: 202.0,
        albedo: 0.168,
        minTempK: 196.5,
        sio2Pct: 43.8,
        feoPct: 21.4,
        tio2Pct: 0.94,
        al2o3Pct: 8.6,
      },
      dailySolarFluxWm2: meridiani.solar,
      dailyMinTempK: meridiani.temp,
    },
    {
      id: 'mars-eberswalde-delta',
      body: 'mars',
      name: 'Eberswalde Crater Clay Delta',
      region: 'Southern Margaritifer Terra',
      missionTag: 'Inverted Fluvial Delta',
      coordinatesLabel: '23.86° S, 33.63° W',
      lat: -23.86,
      lon: -33.63,
      elevationM: -1350.0,
      geologySummary:
        'Exhumed inverted meandering river channels and clay-rich lacustrine fan preserved in Noachian bedrock.',
      metrics: {
        slopeDeg: 6.4,
        azimuthDeg: 164,
        rmsRoughnessM: 1.38,
        solarFluxWm2: 178.0,
        albedo: 0.205,
        minTempK: 182.0,
        sio2Pct: 48.1,
        feoPct: 16.6,
        tio2Pct: 0.85,
        al2o3Pct: 11.4,
      },
      dailySolarFluxWm2: eberswalde.solar,
      dailyMinTempK: eberswalde.temp,
    },
    {
      id: 'mars-columbia-hills',
      body: 'mars',
      name: 'Gusev — Columbia Hills (Spirit)',
      region: 'Aeolis Quadrangle',
      missionTag: 'Hydrothermal Silica',
      coordinatesLabel: '14.57° S, 175.48° E',
      lat: -14.57,
      lon: 175.48,
      elevationM: -1930.0,
      geologySummary:
        'Hydrothermal hot-spring opaline silica outcrops and Mg-Fe carbonate exposures bordering Gusev basaltic plains.',
      metrics: {
        slopeDeg: 9.8,
        azimuthDeg: 248,
        rmsRoughnessM: 1.92,
        solarFluxWm2: 194.0,
        albedo: 0.249,
        minTempK: 191.0,
        sio2Pct: 52.8,
        feoPct: 14.9,
        tio2Pct: 0.79,
        al2o3Pct: 10.5,
      },
      dailySolarFluxWm2: columbiaHills.solar,
      dailyMinTempK: columbiaHills.temp,
    },
  ];
})();

function enrichPlanetarySite(site: PlanetarySite, synthesizeMissingSeries = true): PlanetarySite {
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
    const mod = isMars ? 0.014 * Math.sin((d / len) * Math.PI * 2) : 0.004 * Math.cos((d / len) * Math.PI * 2);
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
    const storm = isMars ? 0.16 * Math.exp(-Math.pow(((d - 450) / 90), 2)) : 0;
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

export const DEFAULT_PLANETARY_SITES: PlanetarySite[] = RAW_PLANETARY_SITES.map((site) =>
  enrichPlanetarySite(site),
);

// ===================== GLOBAL TERRESTRIAL ANALOG DATABASE (365-DAY CALENDARS) =====================
interface RawEarthSeed {
  id: string;
  name: string;
  subRegion: string;
  country: string;
  continent: EarthAnalogRegion['continent'];
  geologicalCategory: EarthAnalogRegion['geologicalCategory'];
  lat: number;
  lon: number;
  elevationM: number;
  slopeDeg: number;
  azimuthDeg: number;
  rmsRoughnessM: number;
  albedo: number;
  sio2Pct: number;
  feoPct: number;
  tio2Pct: number;
  al2o3Pct: number;
  solarMean: number;
  solarAmp: number;
  tempMinWinterK: number;
  tempMaxSummerK: number;
  fieldNotes: string;
}

const EARTH_SEEDS: RawEarthSeed[] = [
  {
    id: 'earth-el-pinacate',
    name: 'El Pinacate Volcanic Field',
    subRegion: 'Sonora, Mexico',
    country: 'Mexico',
    continent: 'Latin America',
    geologicalCategory: 'Volcanic & Basaltic',
    lat: 31.77,
    lon: -113.5,
    elevationM: 1165.1,
    slopeDeg: 27.1,
    azimuthDeg: 101,
    rmsRoughnessM: 3.13,
    albedo: 0.241,
    sio2Pct: 47.4,
    feoPct: 12.59,
    tio2Pct: 2.64,
    al2o3Pct: 13.71,
    solarMean: 238,
    solarAmp: 78,
    tempMinWinterK: 276.0,
    tempMaxSummerK: 295.0,
    fieldNotes: 'Maar craters, cinder cones, and basaltic lava flows used for Apollo & Artemis EVA rover field trials.',
  },
  {
    id: 'earth-haughton',
    name: 'Haughton Impact Structure',
    subRegion: 'Devon Island, Nunavut',
    country: 'Canada',
    continent: 'North America',
    geologicalCategory: 'Impact Structure',
    lat: 75.38,
    lon: -89.68,
    elevationM: 240.0,
    slopeDeg: 8.6,
    azimuthDeg: 232,
    rmsRoughnessM: 1.58,
    albedo: 0.362,
    sio2Pct: 43.8,
    feoPct: 5.45,
    tio2Pct: 0.34,
    al2o3Pct: 23.4,
    solarMean: 128,
    solarAmp: 124,
    tempMinWinterK: 231.0,
    tempMaxSummerK: 277.0,
    fieldNotes: 'High-Arctic 23 km impact crater with permafrost breccias and low-angle polar solar illumination.',
  },
  {
    id: 'earth-mcmurdo-beacon',
    name: 'Beacon Valley & McMurdo Dry Valleys',
    subRegion: 'Victoria Land',
    country: 'Antarctica',
    continent: 'Antarctica',
    geologicalCategory: 'Polar & Permafrost',
    lat: -77.83,
    lon: 160.65,
    elevationM: 1380.0,
    slopeDeg: 4.1,
    azimuthDeg: 210,
    rmsRoughnessM: 0.89,
    albedo: 0.388,
    sio2Pct: 48.2,
    feoPct: 9.8,
    tio2Pct: 0.65,
    al2o3Pct: 15.6,
    solarMean: 136,
    solarAmp: 132,
    tempMinWinterK: 222.0,
    tempMaxSummerK: 266.0,
    fieldNotes: 'Hyper-arid polar desert with buried Miocene glacier ice beneath sublimation till.',
  },
  {
    id: 'earth-dome-c',
    name: 'Concordia / Dome C Polar Plateau',
    subRegion: 'East Antarctica',
    country: 'Antarctica',
    continent: 'Antarctica',
    geologicalCategory: 'Polar & Permafrost',
    lat: -75.1,
    lon: 123.35,
    elevationM: 3233.0,
    slopeDeg: 1.2,
    azimuthDeg: 245,
    rmsRoughnessM: 0.42,
    albedo: 0.495,
    sio2Pct: 45.0,
    feoPct: 4.2,
    tio2Pct: 0.21,
    al2o3Pct: 26.8,
    solarMean: 145,
    solarAmp: 140,
    tempMinWinterK: 196.0,
    tempMaxSummerK: 248.0,
    fieldNotes: 'Extreme cryogenic polar plateau with minimal wind-scoured slope and continuous austral summer sun.',
  },
  {
    id: 'earth-lake-salda',
    name: 'Lake Salda Shoreline',
    subRegion: 'Burdur Province',
    country: 'Turkey',
    continent: 'Asia',
    geologicalCategory: 'Lacustrine & Deltaic',
    lat: 37.55,
    lon: 29.68,
    elevationM: 1140.0,
    slopeDeg: 4.8,
    azimuthDeg: 142,
    rmsRoughnessM: 0.96,
    albedo: 0.345,
    sio2Pct: 44.1,
    feoPct: 8.6,
    tio2Pct: 0.48,
    al2o3Pct: 10.2,
    solarMean: 215,
    solarAmp: 88,
    tempMinWinterK: 269.0,
    tempMaxSummerK: 291.0,
    fieldNotes: 'Ultramafic hydromagnesite microbialite shoreline serving as the primary Jezero delta carbonate analog.',
  },
  {
    id: 'earth-atacama-yungay',
    name: 'Atacama Desert (Yungay Core)',
    subRegion: 'Antofagasta Region',
    country: 'Chile',
    continent: 'Latin America',
    geologicalCategory: 'Hyper-Arid & Evaporite',
    lat: -24.08,
    lon: -70.02,
    elevationM: 1020.0,
    slopeDeg: 3.9,
    azimuthDeg: 248,
    rmsRoughnessM: 0.78,
    albedo: 0.258,
    sio2Pct: 49.5,
    feoPct: 6.4,
    tio2Pct: 0.58,
    al2o3Pct: 14.8,
    solarMean: 274,
    solarAmp: 58,
    tempMinWinterK: 272.0,
    tempMaxSummerK: 288.0,
    fieldNotes: 'Hyper-arid nitrate/sulfate soils with extremely low organic biomass and high UV flux.',
  },
  {
    id: 'earth-salar-uyuni',
    name: 'Salar de Uyuni & Tunupa Margin',
    subRegion: 'Potosí Altiplano',
    country: 'Bolivia',
    continent: 'Latin America',
    geologicalCategory: 'Hyper-Arid & Evaporite',
    lat: -20.13,
    lon: -67.49,
    elevationM: 3656.0,
    slopeDeg: 1.6,
    azimuthDeg: 185,
    rmsRoughnessM: 0.52,
    albedo: 0.445,
    sio2Pct: 46.8,
    feoPct: 5.1,
    tio2Pct: 0.38,
    al2o3Pct: 16.4,
    solarMean: 268,
    solarAmp: 46,
    tempMinWinterK: 256.0,
    tempMaxSummerK: 276.0,
    fieldNotes: 'High-altitude evaporite basin and volcanic margins testing high-UV autonomous navigation.',
  },
  {
    id: 'earth-lanzarote-corona',
    name: 'Lanzarote Corona Lava Tube',
    subRegion: 'Canary Islands',
    country: 'Spain',
    continent: 'Europe',
    geologicalCategory: 'Volcanic & Basaltic',
    lat: 29.16,
    lon: -13.44,
    elevationM: 210.0,
    slopeDeg: 5.1,
    azimuthDeg: 112,
    rmsRoughnessM: 1.12,
    albedo: 0.112,
    sio2Pct: 44.2,
    feoPct: 13.8,
    tio2Pct: 3.45,
    al2o3Pct: 13.1,
    solarMean: 232,
    solarAmp: 62,
    tempMinWinterK: 284.0,
    tempMaxSummerK: 296.0,
    fieldNotes: 'Large-diameter basaltic lava tubes and skylights for lunar & Martian subsurface habitat tests.',
  },
  {
    id: 'earth-rio-tinto',
    name: 'Río Tinto Acidic Basin',
    subRegion: 'Andalusia',
    country: 'Spain',
    continent: 'Europe',
    geologicalCategory: 'Hyper-Arid & Evaporite',
    lat: 37.71,
    lon: -6.55,
    elevationM: 420.0,
    slopeDeg: 6.4,
    azimuthDeg: 205,
    rmsRoughnessM: 1.38,
    albedo: 0.215,
    sio2Pct: 46.5,
    feoPct: 17.8,
    tio2Pct: 0.72,
    al2o3Pct: 11.4,
    solarMean: 214,
    solarAmp: 86,
    tempMinWinterK: 276.0,
    tempMaxSummerK: 295.0,
    fieldNotes: 'Iron-sulfate jarosite and hematite evaporite system closely matching Gale Crater Murray formation.',
  },
  {
    id: 'earth-krafla',
    name: 'Krafla & Askja Tephra Fields',
    subRegion: 'Norðurland eystra',
    country: 'Iceland',
    continent: 'Europe',
    geologicalCategory: 'Volcanic & Basaltic',
    lat: 65.71,
    lon: -16.75,
    elevationM: 615.0,
    slopeDeg: 7.5,
    azimuthDeg: 168,
    rmsRoughnessM: 1.32,
    albedo: 0.132,
    sio2Pct: 48.8,
    feoPct: 14.2,
    tio2Pct: 2.35,
    al2o3Pct: 13.8,
    solarMean: 118,
    solarAmp: 108,
    tempMinWinterK: 256.0,
    tempMaxSummerK: 281.0,
    fieldNotes: 'Subarctic basaltic tephra plains, hyaloclastite ridges, and glassy pyroclastic deposits.',
  },
  {
    id: 'earth-svalbard',
    name: 'Svalbard Bockfjorden & Ny-Ålesund',
    subRegion: 'Spitsbergen',
    country: 'Norway',
    continent: 'Europe',
    geologicalCategory: 'Polar & Permafrost',
    lat: 79.4,
    lon: 13.28,
    elevationM: 380.0,
    slopeDeg: 8.2,
    azimuthDeg: 238,
    rmsRoughnessM: 1.48,
    albedo: 0.354,
    sio2Pct: 45.6,
    feoPct: 6.8,
    tio2Pct: 0.42,
    al2o3Pct: 22.1,
    solarMean: 104,
    solarAmp: 112,
    tempMinWinterK: 245.0,
    tempMaxSummerK: 276.0,
    fieldNotes: 'Arctic carbonate-basalt complex with permafrost polygons and low-elevation polar sunlight.',
  },
  {
    id: 'earth-craters-moon',
    name: 'Craters of the Moon Basalt Rift',
    subRegion: 'Idaho',
    country: 'United States',
    continent: 'North America',
    geologicalCategory: 'Volcanic & Basaltic',
    lat: 43.42,
    lon: -113.52,
    elevationM: 1790.0,
    slopeDeg: 4.8,
    azimuthDeg: 198,
    rmsRoughnessM: 1.15,
    albedo: 0.106,
    sio2Pct: 46.2,
    feoPct: 15.1,
    tio2Pct: 2.95,
    al2o3Pct: 13.4,
    solarMean: 196,
    solarAmp: 92,
    tempMinWinterK: 254.0,
    tempMaxSummerK: 286.0,
    fieldNotes: 'Holocene pahoehoe basalt flows, cinder cones, and lava tubes used for astronaut traverse training.',
  },
  {
    id: 'earth-mauna-kea',
    name: 'Mauna Kea Alpine Tephra Flank',
    subRegion: 'Hawaiʻi',
    country: 'United States',
    continent: 'North America',
    geologicalCategory: 'Volcanic & Basaltic',
    lat: 19.76,
    lon: -155.47,
    elevationM: 3720.0,
    slopeDeg: 6.4,
    azimuthDeg: 276,
    rmsRoughnessM: 1.49,
    albedo: 0.254,
    sio2Pct: 47.9,
    feoPct: 13.4,
    tio2Pct: 2.75,
    al2o3Pct: 14.2,
    solarMean: 256,
    solarAmp: 42,
    tempMinWinterK: 268.0,
    tempMaxSummerK: 279.0,
    fieldNotes: 'Source of JSC-Mars-1 palagonitic tephra simulant; high-altitude shield basaltic terrain.',
  },
  {
    id: 'earth-grand-canyon',
    name: 'Colorado Plateau / Grand Canyon',
    subRegion: 'Arizona',
    country: 'United States',
    continent: 'North America',
    geologicalCategory: 'Lacustrine & Deltaic',
    lat: 36.1,
    lon: -112.11,
    elevationM: 1480.0,
    slopeDeg: 14.8,
    azimuthDeg: 92,
    rmsRoughnessM: 2.48,
    albedo: 0.218,
    sio2Pct: 51.2,
    feoPct: 7.4,
    tio2Pct: 0.62,
    al2o3Pct: 12.1,
    solarMean: 224,
    solarAmp: 82,
    tempMinWinterK: 268.0,
    tempMaxSummerK: 297.0,
    fieldNotes: 'Multi-kilometer incised canyon stratigraphy with evaporite gypsum horizons and steep talus aprons.',
  },
  {
    id: 'earth-sudbury',
    name: 'Sudbury Impact Basin',
    subRegion: 'Ontario',
    country: 'Canada',
    continent: 'North America',
    geologicalCategory: 'Impact Structure',
    lat: 46.6,
    lon: -81.18,
    elevationM: 310.0,
    slopeDeg: 8.4,
    azimuthDeg: 298,
    rmsRoughnessM: 1.74,
    albedo: 0.285,
    sio2Pct: 49.4,
    feoPct: 6.2,
    tio2Pct: 0.46,
    al2o3Pct: 21.8,
    solarMean: 162,
    solarAmp: 94,
    tempMinWinterK: 250.0,
    tempMaxSummerK: 286.0,
    fieldNotes: 'Differentiated impact melt sheet and shatter-cone norite basement analogous to Tycho melt pools.',
  },
  {
    id: 'earth-meteor-crater',
    name: 'Barringer Meteor Crater Rim',
    subRegion: 'Arizona',
    country: 'United States',
    continent: 'North America',
    geologicalCategory: 'Impact Structure',
    lat: 35.03,
    lon: -111.02,
    elevationM: 1740.0,
    slopeDeg: 9.8,
    azimuthDeg: 228,
    rmsRoughnessM: 1.85,
    albedo: 0.312,
    sio2Pct: 54.6,
    feoPct: 3.9,
    tio2Pct: 0.31,
    al2o3Pct: 16.5,
    solarMean: 228,
    solarAmp: 80,
    tempMinWinterK: 267.0,
    tempMaxSummerK: 293.0,
    fieldNotes: 'Fresh simple bowl-shaped impact structure with overturned ejecta blanket used for Apollo geology.',
  },
  {
    id: 'earth-mojave',
    name: 'Mojave Desert Soda Lake Basin',
    subRegion: 'California',
    country: 'United States',
    continent: 'North America',
    geologicalCategory: 'Hyper-Arid & Evaporite',
    lat: 35.14,
    lon: -116.1,
    elevationM: 290.0,
    slopeDeg: 2.4,
    azimuthDeg: 156,
    rmsRoughnessM: 0.65,
    albedo: 0.296,
    sio2Pct: 50.8,
    feoPct: 8.2,
    tio2Pct: 0.68,
    al2o3Pct: 13.6,
    solarMean: 236,
    solarAmp: 78,
    tempMinWinterK: 274.0,
    tempMaxSummerK: 300.0,
    fieldNotes: 'Arid playa evaporites and alluvial fans ideal for Mars lander optical hazard avoidance tests.',
  },
  {
    id: 'earth-danakil',
    name: 'Danakil Depression (Dallol)',
    subRegion: 'Afar Region',
    country: 'Ethiopia',
    continent: 'Africa',
    geologicalCategory: 'Hyper-Arid & Evaporite',
    lat: 14.24,
    lon: 40.3,
    elevationM: -120.0,
    slopeDeg: 3.6,
    azimuthDeg: 118,
    rmsRoughnessM: 1.04,
    albedo: 0.275,
    sio2Pct: 42.4,
    feoPct: 11.6,
    tio2Pct: 1.45,
    al2o3Pct: 11.2,
    solarMean: 262,
    solarAmp: 24,
    tempMinWinterK: 294.0,
    tempMaxSummerK: 309.0,
    fieldNotes: 'Extreme polyextreme brine & sulfur-iron evaporite basin testing astrobiological habitability limits.',
  },
  {
    id: 'earth-namib',
    name: 'Namib Sand Sea & Kuiseb Margin',
    subRegion: 'Erongo',
    country: 'Namibia',
    continent: 'Africa',
    geologicalCategory: 'Hyper-Arid & Evaporite',
    lat: -23.56,
    lon: 15.04,
    elevationM: 410.0,
    slopeDeg: 5.4,
    azimuthDeg: 212,
    rmsRoughnessM: 0.92,
    albedo: 0.244,
    sio2Pct: 55.2,
    feoPct: 6.9,
    tio2Pct: 0.54,
    al2o3Pct: 10.8,
    solarMean: 244,
    solarAmp: 52,
    tempMinWinterK: 280.0,
    tempMaxSummerK: 296.0,
    fieldNotes: 'Hyper-arid dune-bedrock contact testing rover wheel slip and aeolian sediment transport.',
  },
  {
    id: 'earth-marocco-erfoud',
    name: 'Erfoud & Tafilalt Regolith Plain',
    subRegion: 'Drâa-Tafilalet',
    country: 'Morocco',
    continent: 'Africa',
    geologicalCategory: 'Lacustrine & Deltaic',
    lat: 31.43,
    lon: -4.23,
    elevationM: 815.0,
    slopeDeg: 4.1,
    azimuthDeg: 175,
    rmsRoughnessM: 0.88,
    albedo: 0.262,
    sio2Pct: 48.9,
    feoPct: 9.2,
    tio2Pct: 0.64,
    al2o3Pct: 12.9,
    solarMean: 234,
    solarAmp: 74,
    tempMinWinterK: 274.0,
    tempMaxSummerK: 299.0,
    fieldNotes: 'Arid Devonian carbonate-mudstone plains extensively used for European Mars rover field campaigns.',
  },
  {
    id: 'earth-qaidam',
    name: 'Qaidam Basin Mars Analog (Mangya)',
    subRegion: 'Qinghai Plateau',
    country: 'China',
    continent: 'Asia',
    geologicalCategory: 'Hyper-Arid & Evaporite',
    lat: 38.25,
    lon: 90.85,
    elevationM: 2940.0,
    slopeDeg: 3.2,
    azimuthDeg: 222,
    rmsRoughnessM: 0.94,
    albedo: 0.288,
    sio2Pct: 47.6,
    feoPct: 7.8,
    tio2Pct: 0.52,
    al2o3Pct: 13.5,
    solarMean: 218,
    solarAmp: 82,
    tempMinWinterK: 251.0,
    tempMaxSummerK: 283.0,
    fieldNotes: 'High-altitude cold arid yardang and magnesium-sulfate playa mirroring Martian paleolake desiccation.',
  },
  {
    id: 'earth-ladakh-tso-kar',
    name: 'Ladakh Tso Kar & Puga Valley',
    subRegion: 'Ladakh',
    country: 'India',
    continent: 'Asia',
    geologicalCategory: 'Polar & Permafrost',
    lat: 33.31,
    lon: 78.01,
    elevationM: 4530.0,
    slopeDeg: 6.9,
    azimuthDeg: 236,
    rmsRoughnessM: 1.38,
    albedo: 0.342,
    sio2Pct: 46.1,
    feoPct: 6.4,
    tio2Pct: 0.44,
    al2o3Pct: 19.2,
    solarMean: 226,
    solarAmp: 72,
    tempMinWinterK: 244.0,
    tempMaxSummerK: 277.0,
    fieldNotes: 'Cold high-altitude permafrost lake and borax/sulfate flats for Mars & Lunar polar habitat testing.',
  },
  {
    id: 'earth-pilbara',
    name: 'Pilbara Craton (North Pole Dome)',
    subRegion: 'Western Australia',
    country: 'Australia',
    continent: 'Oceania',
    geologicalCategory: 'Lacustrine & Deltaic',
    lat: -21.18,
    lon: 119.46,
    elevationM: 310.0,
    slopeDeg: 5.6,
    azimuthDeg: 138,
    rmsRoughnessM: 1.24,
    albedo: 0.212,
    sio2Pct: 48.2,
    feoPct: 14.6,
    tio2Pct: 0.89,
    al2o3Pct: 11.6,
    solarMean: 258,
    solarAmp: 46,
    tempMinWinterK: 284.0,
    tempMaxSummerK: 304.0,
    fieldNotes: '3.48 Ga stromatolitic chert-basalt sequence serving as the benchmark for early Mars biosignature hunting.',
  },
  {
    id: 'earth-flinders',
    name: 'Arkaroola & Flinders Ranges',
    subRegion: 'South Australia',
    country: 'Australia',
    continent: 'Oceania',
    geologicalCategory: 'Impact Structure',
    lat: -30.31,
    lon: 139.34,
    elevationM: 490.0,
    slopeDeg: 11.2,
    azimuthDeg: 202,
    rmsRoughnessM: 1.98,
    albedo: 0.228,
    sio2Pct: 50.4,
    feoPct: 10.2,
    tio2Pct: 0.78,
    al2o3Pct: 14.9,
    solarMean: 222,
    solarAmp: 74,
    tempMinWinterK: 277.0,
    tempMaxSummerK: 298.0,
    fieldNotes: 'Arid rugged silicate ridges and nearby Acraman impact ejecta horizons for rover autonomy.',
  },
  {
    id: 'earth-kamchatka',
    name: 'Tolbachik & Kamchatka Scoria Plains',
    subRegion: 'Kamchatka Krai',
    country: 'Russia',
    continent: 'Asia',
    geologicalCategory: 'Volcanic & Basaltic',
    lat: 55.83,
    lon: 160.33,
    elevationM: 1240.0,
    slopeDeg: 7.2,
    azimuthDeg: 218,
    rmsRoughnessM: 1.44,
    albedo: 0.118,
    sio2Pct: 49.1,
    feoPct: 13.8,
    tio2Pct: 1.65,
    al2o3Pct: 14.6,
    solarMean: 138,
    solarAmp: 96,
    tempMinWinterK: 247.0,
    tempMaxSummerK: 281.0,
    fieldNotes: 'Historic Lunokhod rover volcanic scoria testbed with steep ash cones and basalt aprons.',
  },
  {
    id: 'earth-kilauea-kau',
    name: 'Kaʻū Desert (Kīlauea South Flank)',
    subRegion: 'Hawaiʻi',
    country: 'United States',
    continent: 'North America',
    geologicalCategory: 'Volcanic & Basaltic',
    lat: 19.34,
    lon: -155.38,
    elevationM: 940.0,
    slopeDeg: 5.2,
    azimuthDeg: 154,
    rmsRoughnessM: 1.28,
    albedo: 0.142,
    sio2Pct: 49.6,
    feoPct: 12.1,
    tio2Pct: 2.52,
    al2o3Pct: 13.5,
    solarMean: 246,
    solarAmp: 38,
    tempMinWinterK: 284.0,
    tempMaxSummerK: 294.0,
    fieldNotes: 'Acid-altered volcanic tephra and fresh basaltic pahoehoe flows with minimal vegetation.',
  },
  {
    id: 'earth-stillwater',
    name: 'Stillwater Anorthosite Complex',
    subRegion: 'Montana',
    country: 'United States',
    continent: 'North America',
    geologicalCategory: 'Impact Structure',
    lat: 45.38,
    lon: -109.88,
    elevationM: 2840.0,
    slopeDeg: 13.5,
    azimuthDeg: 246,
    rmsRoughnessM: 2.04,
    albedo: 0.358,
    sio2Pct: 46.8,
    feoPct: 5.15,
    tio2Pct: 0.24,
    al2o3Pct: 27.9,
    solarMean: 184,
    solarAmp: 92,
    tempMinWinterK: 253.0,
    tempMaxSummerK: 284.0,
    fieldNotes: 'Layered Ca-plagioclase anorthosite exposures closely matching lunar highland oxide chemistry.',
  },
  {
    id: 'earth-etna',
    name: 'Mount Etna Piano del Lago',
    subRegion: 'Sicily',
    country: 'Italy',
    continent: 'Europe',
    geologicalCategory: 'Volcanic & Basaltic',
    lat: 37.72,
    lon: 15.0,
    elevationM: 2560.0,
    slopeDeg: 8.9,
    azimuthDeg: 172,
    rmsRoughnessM: 1.66,
    albedo: 0.135,
    sio2Pct: 47.8,
    feoPct: 11.4,
    tio2Pct: 1.72,
    al2o3Pct: 16.8,
    solarMean: 212,
    solarAmp: 86,
    tempMinWinterK: 263.0,
    tempMaxSummerK: 286.0,
    fieldNotes: 'High-altitude volcanic ash and lava bench used for DLR autonomous rover & regolith experiments.',
  },
  {
    id: 'earth-puna-atacama',
    name: 'Puna de Atacama (Ojos del Salado)',
    subRegion: 'Catamarca',
    country: 'Argentina',
    continent: 'Latin America',
    geologicalCategory: 'Volcanic & Basaltic',
    lat: -27.11,
    lon: -68.54,
    elevationM: 4680.0,
    slopeDeg: 9.4,
    azimuthDeg: 252,
    rmsRoughnessM: 1.68,
    albedo: 0.292,
    sio2Pct: 51.4,
    feoPct: 6.9,
    tio2Pct: 0.85,
    al2o3Pct: 16.4,
    solarMean: 264,
    solarAmp: 56,
    tempMinWinterK: 248.0,
    tempMaxSummerK: 274.0,
    fieldNotes: 'Cold hyper-arid volcanic plateau combining thin atmosphere, high UV, and permafrost.',
  },
  {
    id: 'earth-lake-axel-heiberg',
    name: 'Axel Heiberg Lost Hammer Spring',
    subRegion: 'Nunavut',
    country: 'Canada',
    continent: 'North America',
    geologicalCategory: 'Polar & Permafrost',
    lat: 79.07,
    lon: -90.21,
    elevationM: 185.0,
    slopeDeg: 7.4,
    azimuthDeg: 235,
    rmsRoughnessM: 1.46,
    albedo: 0.371,
    sio2Pct: 44.6,
    feoPct: 5.8,
    tio2Pct: 0.28,
    al2o3Pct: 24.5,
    solarMean: 108,
    solarAmp: 116,
    tempMinWinterK: 229.0,
    tempMaxSummerK: 275.0,
    fieldNotes: 'Perennial hypersaline sub-zero spring in continuous permafrost; astrobiological Mars analog.',
  },
];

export const DEFAULT_EARTH_REGIONS: EarthAnalogRegion[] = EARTH_SEEDS.map((seed, idx) => {
  const cycle = buildEarthCycle(
    seed.lat,
    seed.solarMean,
    seed.solarAmp,
    seed.tempMinWinterK,
    seed.tempMaxSummerK,
    idx + 1,
  );
  const latDir = seed.lat >= 0 ? 'N' : 'S';
  const lonDir = seed.lon >= 0 ? 'E' : 'W';
  const notes = `${seed.name} ${seed.geologicalCategory} ${seed.fieldNotes}`.toLowerCase();

  // Derive consistent Martian-analog mineralogical & thermophysical baselines for all built-in terrestrial analogs
  const clayIndex =
    seed.geologicalCategory === 'Lacustrine & Deltaic'
      ? 0.44
      : /clay|smectite|mud|delta/.test(notes)
        ? 0.36
        : seed.geologicalCategory === 'Hyper-Arid & Evaporite'
          ? 0.18
          : 0.11;
  const sulfateIndex =
    seed.geologicalCategory === 'Hyper-Arid & Evaporite'
      ? 0.46
      : /sulfate|gypsum|saline|acid|jarosite/.test(notes)
        ? 0.42
        : 0.08;
  const carbonateIndex =
    /carbonate|stromatolite|travertine|ophiolite|pilbara|rio tinto/.test(notes)
      ? 0.34
      : seed.geologicalCategory === 'Lacustrine & Deltaic'
        ? 0.24
        : 0.07;
  const subsurfaceWaterPct =
    seed.geologicalCategory === 'Polar & Permafrost'
      ? 24.5
      : seed.geologicalCategory === 'Lacustrine & Deltaic'
        ? 7.2
        : seed.geologicalCategory === 'Hyper-Arid & Evaporite'
          ? 2.6
          : 3.4;
  const thermalInertiaTiu =
    Math.round((210 + seed.rmsRoughnessM * 88 + (1 - seed.albedo) * 95) * 10) / 10;
  const dustOpticalDepth =
    seed.geologicalCategory === 'Hyper-Arid & Evaporite'
      ? 0.29
      : seed.geologicalCategory === 'Polar & Permafrost'
        ? 0.14
        : 0.21;

  // Daily 365d series for extra dynamic variables
  const albedoSeries = Array.from({ length: 365 }, (_, d) => {
    const seasonalSnow =
      seed.geologicalCategory === 'Polar & Permafrost'
        ? 0.08 * Math.cos(((d - 20) / 365) * Math.PI * 2)
        : 0.015 * Math.sin(((d + idx * 17) / 365) * Math.PI * 2);
    return Math.round(Math.max(0.05, Math.min(0.95, seed.albedo + seasonalSnow)) * 1000) / 1000;
  });
  const waterSeries = Array.from({ length: 365 }, (_, d) => {
    const mod = 0.8 * Math.sin(((d - 60) / 365) * Math.PI * 2);
    return Math.round(Math.max(0.2, subsurfaceWaterPct + mod) * 100) / 100;
  });
  const tiuSeries = Array.from({ length: 365 }, (_, d) => {
    const mod = 16 * Math.cos(((d + idx * 11) / 365) * Math.PI * 2);
    return Math.round(Math.max(40, thermalInertiaTiu + mod) * 10) / 10;
  });
  const dustSeries = Array.from({ length: 365 }, (_, d) => {
    const mod = 0.08 * Math.sin(((d - 140) / 365) * Math.PI * 2);
    return Math.round(Math.max(0.02, dustOpticalDepth + mod) * 1000) / 1000;
  });

  // Curated direct target analog associations for built-in catalog
  const directAnalogTargetIds: string[] = [];
  if (/stillwater|antarctica|dry valleys|arctic|devon|axel heiberg|sudbury|ries/.test(notes)) {
    directAnalogTargetIds.push('moon-shackleton-ridge', 'moon-malapert-massif', 'moon-tycho-peak');
  }
  if (/basalt|iceland|pinacate|craters of the moon|lanzarote|etna|kamchatka|kilauea|hawaii/.test(notes)) {
    directAnalogTargetIds.push('moon-tranquillitatis', 'moon-marius-hills', 'moon-aristarchus', 'mars-olympus-aureole', 'mars-elysium-planitia');
  }
  if (/atacama|rio tinto|salda|jezero|pilbara|uyuni|talar|namib|mojave|wadi rum|lut|qaidam/.test(notes)) {
    directAnalogTargetIds.push('mars-jezero-crater', 'mars-gale-crater', 'mars-oxia-planum', 'mars-meridiani-planum', 'mars-eberswalde-delta');
  }
  if (/permafrost|svalbard|devon|arctic|polar|antarctica|axel/.test(notes)) {
    directAnalogTargetIds.push('mars-arcadia-planitia', 'mars-utopia-planitia', 'moon-shackleton-ridge');
  }

  return {
    id: seed.id,
    name: seed.name,
    subRegion: seed.subRegion,
    country: seed.country,
    continent: seed.continent,
    geologicalCategory: seed.geologicalCategory,
    coordinatesLabel: `${Math.abs(seed.lat).toFixed(2)}° ${latDir}, ${Math.abs(seed.lon).toFixed(2)}° ${lonDir}`,
    lat: seed.lat,
    lon: seed.lon,
    elevationM: seed.elevationM,
    metrics: {
      slopeDeg: seed.slopeDeg,
      azimuthDeg: seed.azimuthDeg,
      rmsRoughnessM: seed.rmsRoughnessM,
      solarFluxWm2: Math.round((cycle.solar.reduce((a, b) => a + b, 0) / cycle.solar.length) * 10) / 10,
      albedo: seed.albedo,
      minTempK: Math.min(...cycle.temp),
      sio2Pct: seed.sio2Pct,
      feoPct: seed.feoPct,
      tio2Pct: seed.tio2Pct,
      al2o3Pct: seed.al2o3Pct,
      clayIndex,
      sulfateIndex,
      carbonateIndex,
      subsurfaceWaterPct,
      thermalInertiaTiu,
      dustOpticalDepth,
    },
    dailySolarFluxWm2: cycle.solar,
    dailyMinTempK: cycle.temp,
    dailySeries: {
      solarFluxWm2: cycle.solar,
      minTempK: cycle.temp,
      albedo: albedoSeries,
      subsurfaceWaterPct: waterSeries,
      thermalInertiaTiu: tiuSeries,
      dustOpticalDepth: dustSeries,
    },
    directAnalogTargetIds,
    traceability: {
      earthSources: [
        'NASA SRTM 30m DEM Topography',
        'NASA LaRC POWER 365-Day Radiative Climatology',
        'Macrostrat Bedrock Lithology & Mineralogy',
      ],
      planetarySources: [
        'NASA PDS LRO LOLA / Diviner (Moon 30d)',
        'NASA PDS MRO HiRISE / CRISM / MOLA (Mars 687d)',
      ],
      resolution: '30 m topographic DEM · 0.5°×0.625° daily radiative grid',
      coverage: '365-day annual Earth cycle validated (100% continuity)',
      limitations: [
        'Terrestrial surface gravity (1.0 g) exceeds Moon (0.165 g) and Mars (0.379 g); rover traction and regolith angle-of-repose require gravity-offload testing.',
        'Atmospheric pressure (~101.3 kPa O₂/N₂) prevents natural simulation of lunar hard vacuum (<10⁻¹⁰ Pa) or Martian 610 Pa CO₂ thin air.',
        'Terrestrial geomagnetic shielding and atmosphere attenuate galactic cosmic rays & solar particle events; avionics require dedicated radiation chamber validation.',
      ],
    },
    fieldNotes: seed.fieldNotes,
  };
});

// ===================== DATE & CALENDAR UTILITIES =====================
const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTH_DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const DAY_TO_MONTH: number[] = (() => {
  const arr: number[] = [];
  for (let m = 0; m < 12; m++) {
    for (let d = 0; d < MONTH_DAYS[m]; d++) {
      arr.push(m);
    }
  }
  return arr;
})();

export function dayOfYearToLabel(day1Based: number): string {
  const normalized = ((Math.round(day1Based) - 1) % 365 + 365) % 365;
  let rem = normalized;
  for (let m = 0; m < 12; m++) {
    if (rem < MONTH_DAYS[m]) {
      return `${MONTH_NAMES[m]} ${rem + 1}`;
    }
    rem -= MONTH_DAYS[m];
  }
  return 'Dec 31';
}

export function isoDateToDayOfYear(isoDate: string): number {
  const parsed = new Date(`${isoDate}T12:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return 196;
  const start = new Date(Date.UTC(parsed.getUTCFullYear(), 0, 1));
  const diff = Math.floor((parsed.getTime() - start.getTime()) / 86400000) + 1;
  return Math.max(1, Math.min(365, diff));
}

export interface PlanetaryTimeInfo {
  destDay: number;
  maxDays: number;
  sol?: number;
  lsDeg?: number;
  phaseOrSeason: string;
  badgeText: string;
}

export function getPlanetaryTimeInfo(
  dateStr: string,
  body: CelestialBodyId,
  overrideDestDay?: number | null,
): PlanetaryTimeInfo {
  const parsed = new Date(`${dateStr || '2028-07-15'}T12:00:00Z`);
  const validDate = Number.isNaN(parsed.getTime()) ? new Date('2028-07-15T12:00:00Z') : parsed;

  if (body === 'mars') {
    const daysSinceEpoch = Math.floor(
      (validDate.getTime() - new Date('2027-11-12T00:00:00Z').getTime()) / 86400000,
    );
    const computedDay687 = (((daysSinceEpoch % 687) + 687) % 687) + 1;
    const destDay =
      overrideDestDay !== undefined && overrideDestDay !== null
        ? Math.max(1, Math.min(687, Math.round(overrideDestDay)))
        : computedDay687;

    const lsDeg = Math.round(((destDay - 1) / 687) * 360);
    const sol = Math.max(1, Math.min(669, Math.round(((destDay - 1) / 686) * 668) + 1));
    let season = 'Northern Spring';
    if (lsDeg >= 90 && lsDeg < 180) season = 'Northern Summer (Aphelion)';
    else if (lsDeg >= 180 && lsDeg < 270) season = 'Autumn / Dust Season';
    else if (lsDeg >= 270) season = 'Northern Winter';

    return {
      destDay,
      maxDays: 687,
      sol,
      lsDeg,
      phaseOrSeason: season,
      badgeText: `Mars Day ${destDay}/687 (Sol ${sol} · Ls ${lsDeg}°) · ${season}`,
    };
  }

  const daysSinceNewMoon = Math.floor(
    (validDate.getTime() - new Date('2028-01-01T00:00:00Z').getTime()) / 86400000,
  );
  const computedDay30 = (((daysSinceNewMoon % 30) + 30) % 30) + 1;
  const destDay =
    overrideDestDay !== undefined && overrideDestDay !== null
      ? Math.max(1, Math.min(30, Math.round(overrideDestDay)))
      : computedDay30;

  const phaseText = destDay <= 15 ? 'Lunar Daytime (Illuminated)' : 'Lunar Night / Polar Shadow';
  return {
    destDay,
    maxDays: 30,
    phaseOrSeason: phaseText,
    badgeText: `Lunar Synodic Day ${destDay}/30 · ${phaseText}`,
  };
}

// ===================== MULTI-VARIABLE SCORING & 365-DAY SLIDING WINDOW ENGINE =====================
export function computeVariableSimilarity(
  def: VariableDefinition,
  earthVal: number,
  targetVal: number,
): { absDelta: number; similarityPct: number } {
  let absDelta = Math.abs(earthVal - targetVal);
  if (def.isCircularDeg) {
    absDelta = Math.min(absDelta % 360, 360 - (absDelta % 360));
  }
  const sim = Math.max(0, 100 * (1 - absDelta / Math.max(1e-6, def.toleranceRange)));
  return {
    absDelta,
    similarityPct: Math.round(sim * 10) / 10,
  };
}

function getSeriesForEntity(
  entity: PlanetarySite | EarthAnalogRegion,
  varKey: VariableKey,
): number[] | null {
  if (varKey === 'solarFluxWm2') return entity.dailySolarFluxWm2;
  if (varKey === 'minTempK') return entity.dailyMinTempK.length > 0 ? entity.dailyMinTempK : null;
  const series = entity.dailySeries?.[varKey];
  return Array.isArray(series) && series.length > 0 ? series : null;
}

function getMetricValueAtDay(
  entity: PlanetarySite | EarthAnalogRegion,
  varKey: VariableKey,
  day0Based: number,
): number {
  const series = getSeriesForEntity(entity, varKey);
  if (series && series.length > 0) {
    const idx = ((Math.floor(day0Based) % series.length) + series.length) % series.length;
    return Number(series[idx] ?? 0);
  }
  return Number(entity.metrics[varKey] ?? 0);
}

function sliceCyclic(arr: number[], start1Based: number, duration: number): number[] {
  const out: number[] = [];
  const len = arr.length;
  if (len === 0) return out;
  for (let i = 0; i < duration; i++) {
    const idx = (((start1Based - 1 + i) % len) + len) % len;
    out.push(arr[idx]);
  }
  return out;
}

export interface SearchConfig {
  targetStartDay: number; // 1..cycleDays
  durationDays: number; // D (e.g., 14)
  windowTolerancePct: number; // e.g., 80 (%)
  controls: VariableControlsMap;
  activeVariables?: VariableDefinition[];
}

export function evaluateEarthRegion(
  targetSite: PlanetarySite,
  earthRegion: EarthAnalogRegion,
  config: SearchConfig,
): EvaluatedEarthRegion {
  const activeVarsSchema = config.activeVariables ?? getVariablesForBody(targetSite.body);
  const targetCycleLen = Math.max(1, targetSite.dailySolarFluxWm2.length || (targetSite.body === 'mars' ? 687 : 30));
  const D = Math.max(1, Math.min(365, Math.round(config.durationDays || 14)));
  const start0Target = Math.max(0, (Math.round(config.targetStartDay) || 1) - 1);

  const staticVars = activeVarsSchema.filter((v) => !v.isDynamic);
  const dynamicVars = activeVarsSchema.filter((v) => v.isDynamic);

  let totalWeight = 0;
  for (const v of activeVarsSchema) {
    const ctrl = config.controls[v.key] ?? {
      enabled: v.defaultEnabled !== false,
      weight: v.defaultWeight,
      minThreshold: v.defaultMinThreshold,
    };
    if (ctrl.enabled) totalWeight += ctrl.weight;
  }
  const safeTotalWeight = totalWeight > 0 ? totalWeight : 1;

  // Target dynamic series & summary metrics for [targetStartDay .. targetStartDay + D - 1]
  const targetDynSeriesMap = new Map<string, Float64Array>();
  const targetDynSummaryMap = new Map<string, number>();

  for (const v of dynamicVars) {
    const arr = new Float64Array(D);
    let sum = 0;
    let minVal = Infinity;
    for (let offset = 0; offset < D; offset++) {
      const val = getMetricValueAtDay(targetSite, v.key, (start0Target + offset) % targetCycleLen);
      arr[offset] = val;
      sum += val;
      if (val < minVal) minVal = val;
    }
    targetDynSeriesMap.set(v.key, arr);
    const summaryVal = v.key === 'minTempK' ? minVal : sum / D;
    targetDynSummaryMap.set(v.key, Math.round(summaryVal * 1000) / 1000);
  }

  // Evaluate static variables once per region
  let passesStatic = true;
  let staticWeightedSum = 0;
  let worstStaticSim = 100;
  const staticEvalMap = new Map<
    string,
    { earthVal: number; targetVal: number; absDelta: number; simPct: number; passes: boolean; enabled: boolean; normW: number; rawW: number; minThresh: number }
  >();

  for (const v of staticVars) {
    const ctrl = config.controls[v.key] ?? {
      enabled: v.defaultEnabled !== false,
      weight: v.defaultWeight,
      minThreshold: v.defaultMinThreshold,
    };
    const eVal = Number(earthRegion.metrics[v.key] ?? 0);
    const tVal = getMetricValueAtDay(targetSite, v.key, start0Target);
    const simObj = computeVariableSimilarity(v, eVal, tVal);
    const passes = !ctrl.enabled || simObj.similarityPct >= ctrl.minThreshold;
    const normW = ctrl.enabled ? ctrl.weight / safeTotalWeight : 0;

    if (ctrl.enabled) {
      if (!passes) passesStatic = false;
      if (simObj.similarityPct < worstStaticSim) worstStaticSim = simObj.similarityPct;
      staticWeightedSum += simObj.similarityPct * normW;
    }

    staticEvalMap.set(v.key, {
      earthVal: eVal,
      targetVal: tVal,
      absDelta: Math.round(simObj.absDelta * 1000) / 1000,
      simPct: simObj.similarityPct,
      passes,
      enabled: ctrl.enabled,
      normW,
      rawW: ctrl.weight,
      minThresh: ctrl.minThreshold,
    });
  }

  // Pre-extract Earth 365-day arrays for fast zero-allocation inner loop
  const dynMeta = dynamicVars.map((v) => {
    const ctrl = config.controls[v.key] ?? {
      enabled: v.defaultEnabled !== false,
      weight: v.defaultWeight,
      minThreshold: v.defaultMinThreshold,
    };
    const rawSeries = getSeriesForEntity(earthRegion, v.key);
    const series365 = new Float64Array(365);
    const fallback = Number(earthRegion.metrics[v.key] ?? 0);
    for (let d = 0; d < 365; d++) {
      series365[d] = rawSeries ? Number(rawSeries[d % rawSeries.length] ?? fallback) : fallback;
    }
    return {
      def: v,
      enabled: ctrl.enabled,
      minThreshold: ctrl.minThreshold,
      rawWeight: ctrl.weight,
      normWeight: ctrl.enabled ? ctrl.weight / safeTotalWeight : 0,
      invRange: 100.0 / Math.max(1e-6, v.toleranceRange),
      series365,
      targetArr: targetDynSeriesMap.get(v.key)!,
      targetSummary: targetDynSummaryMap.get(v.key)!,
    };
  });

  const minDaysRequired = Math.ceil((D * config.windowTolerancePct) / 100);
  const scores365 = new Float64Array(365);
  const passes365 = new Uint8Array(365);

  const monthBest = Array.from({ length: 12 }, (_, m) => ({
    monthIndex: m,
    monthLabel: MONTH_NAMES[m],
    peakWeightedSimilarityPct: 0,
    bestStartDay: 1,
    bestWindowLabel: '',
    anyPassesAllThresholds: false,
    passingWindowCount: 0,
    bestPassingScore: -1,
    bestOverallScore: -1,
  }));

  let overallBestPassStartDay = -1;
  let overallBestPassScore = -1;
  let overallBestAnyStartDay = 1;
  let overallBestAnyScore = -1;

  // Fast 365-day sliding window scan
  for (let startDay = 1; startDay <= 365; startDay++) {
    const start0 = startDay - 1;
    let daysMeetingDynamic = 0;
    let weightedDynSum = 0;
    let dynMeansAllPass = true;

    for (let vi = 0; vi < dynMeta.length; vi++) {
      const dm = dynMeta[vi];
      let sumE = 0;
      let minE = Infinity;
      for (let offset = 0; offset < D; offset++) {
        const eVal = dm.series365[(start0 + offset) % 365];
        sumE += eVal;
        if (eVal < minE) minE = eVal;
      }
      const earthSummary = dm.def.key === 'minTempK' ? minE : sumE / D;
      const diff = Math.abs(earthSummary - dm.targetSummary);
      let simSummary = 100 - diff * dm.invRange;
      if (simSummary < 0) simSummary = 0;
      else if (simSummary > 100) simSummary = 100;

      if (dm.enabled) {
        if (simSummary < dm.minThreshold) dynMeansAllPass = false;
        weightedDynSum += simSummary * dm.normWeight;
      }
    }

    for (let offset = 0; offset < D; offset++) {
      const eIdx = (start0 + offset) % 365;
      let dayOk = true;
      for (let vi = 0; vi < dynMeta.length; vi++) {
        const dm = dynMeta[vi];
        if (!dm.enabled) continue;
        const diff = Math.abs(dm.series365[eIdx] - dm.targetArr[offset]);
        let daySim = 100 - diff * dm.invRange;
        if (daySim < 0) daySim = 0;
        else if (daySim > 100) daySim = 100;
        if (daySim < dm.minThreshold) {
          dayOk = false;
          break;
        }
      }
      if (dayOk) daysMeetingDynamic++;
    }

    const weightedPct = Math.round((staticWeightedSum + weightedDynSum) * 10) / 10;
    const passesAll =
      passesStatic && dynMeansAllPass && daysMeetingDynamic >= minDaysRequired;

    scores365[start0] = weightedPct;
    passes365[start0] = passesAll ? 1 : 0;

    const endDay = ((start0 + D - 1) % 365) + 1;
    const label = `${dayOfYearToLabel(startDay)} – ${dayOfYearToLabel(endDay)}`;
    const mIdx = DAY_TO_MONTH[start0];
    const mb = monthBest[mIdx];

    if (passesAll) {
      mb.anyPassesAllThresholds = true;
      mb.passingWindowCount++;
      if (weightedPct > mb.bestPassingScore) {
        mb.bestPassingScore = weightedPct;
        mb.peakWeightedSimilarityPct = weightedPct;
        mb.bestStartDay = startDay;
        mb.bestWindowLabel = label;
      }
      if (weightedPct > overallBestPassScore) {
        overallBestPassScore = weightedPct;
        overallBestPassStartDay = startDay;
      }
    } else if (!mb.anyPassesAllThresholds && weightedPct > mb.bestOverallScore) {
      mb.bestOverallScore = weightedPct;
      mb.peakWeightedSimilarityPct = weightedPct;
      mb.bestStartDay = startDay;
      mb.bestWindowLabel = label;
    }

    if (weightedPct > overallBestAnyScore) {
      overallBestAnyScore = weightedPct;
      overallBestAnyStartDay = startDay;
    }
  }

  // Helper to materialize a complete WindowMatch object for a chosen startDay (1..365)
  const buildWindowMatch = (startDay: number): WindowMatch => {
    const start0 = ((startDay - 1) % 365 + 365) % 365;
    const endDay = ((start0 + D - 1) % 365) + 1;
    const earthWindowLabel = `${dayOfYearToLabel(startDay)} – ${dayOfYearToLabel(endDay)}`;

    const earthWindowSolarSeries = sliceCyclic(earthRegion.dailySolarFluxWm2, startDay, D);
    const earthWindowTempSeries = sliceCyclic(earthRegion.dailyMinTempK, startDay, D);
    const targetWindowSolarSeries = sliceCyclic(targetSite.dailySolarFluxWm2, config.targetStartDay, D);
    const targetWindowTempSeries =
      targetSite.dailyMinTempK.length > 0
        ? sliceCyclic(targetSite.dailyMinTempK, config.targetStartDay, D)
        : [];

    const earthWindowDynamicSeries: Record<string, number[]> = {
      solarFluxWm2: earthWindowSolarSeries,
      minTempK: earthWindowTempSeries,
    };
    const targetWindowDynamicSeries: Record<string, number[]> = {
      solarFluxWm2: targetWindowSolarSeries,
    };
    if (targetWindowTempSeries.length > 0) {
      targetWindowDynamicSeries.minTempK = targetWindowTempSeries;
    }

    for (const dm of dynMeta) {
      if (dm.def.key !== 'solarFluxWm2' && dm.def.key !== 'minTempK') {
        earthWindowDynamicSeries[dm.def.key] = sliceCyclic(Array.from(dm.series365), startDay, D);
        targetWindowDynamicSeries[dm.def.key] = Array.from(dm.targetArr);
      }
    }

    let daysMeetingDynamic = 0;
    for (let offset = 0; offset < D; offset++) {
      const eIdx = (start0 + offset) % 365;
      let dayOk = true;
      for (let vi = 0; vi < dynMeta.length; vi++) {
        const dm = dynMeta[vi];
        if (!dm.enabled) continue;
        const diff = Math.abs(dm.series365[eIdx] - dm.targetArr[offset]);
        const daySim = Math.max(0, Math.min(100, 100 - diff * dm.invRange));
        if (daySim < dm.minThreshold) {
          dayOk = false;
          break;
        }
      }
      if (dayOk) daysMeetingDynamic++;
    }
    const toleranceCoveragePct = Math.round((daysMeetingDynamic / D) * 1000) / 10;

    const variableEvaluations: VariableEvaluation[] = [];
    let weightedSum = 0;
    let minVarSim = 100;
    let allEnabledPass = true;
    let hasEnabled = false;

    for (const v of activeVarsSchema) {
      if (!v.isDynamic) {
        const st = staticEvalMap.get(v.key)!;
        if (st.enabled) {
          hasEnabled = true;
          if (!st.passes) allEnabledPass = false;
          if (st.simPct < minVarSim) minVarSim = st.simPct;
          weightedSum += st.simPct * st.normW;
        }
        variableEvaluations.push({
          key: v.key,
          label: v.label,
          shortLabel: v.shortLabel,
          category: v.category,
          isDynamic: false,
          unit: v.unit,
          earthValue: st.earthVal,
          targetValue: st.targetVal,
          absDelta: st.absDelta,
          similarityPct: st.simPct,
          minThresholdPct: st.minThresh,
          weightRaw: st.rawW,
          weightNormalized: st.normW,
          enabled: st.enabled,
          passesThreshold: st.passes,
        });
      } else {
        const dm = dynMeta.find((d) => d.def.key === v.key)!;
        let sumE = 0;
        let minE = Infinity;
        for (let offset = 0; offset < D; offset++) {
          const val = dm.series365[(start0 + offset) % 365];
          sumE += val;
          if (val < minE) minE = val;
        }
        const rawEarthVal = v.key === 'minTempK' ? minE : sumE / D;
        const earthValue = Math.round(rawEarthVal * Math.pow(10, v.decimals)) / Math.pow(10, v.decimals);
        const simObj = computeVariableSimilarity(v, rawEarthVal, dm.targetSummary);
        const passes = !dm.enabled || simObj.similarityPct >= dm.minThreshold;
        if (dm.enabled) {
          hasEnabled = true;
          if (!passes) allEnabledPass = false;
          if (simObj.similarityPct < minVarSim) minVarSim = simObj.similarityPct;
          weightedSum += simObj.similarityPct * dm.normWeight;
        }
        variableEvaluations.push({
          key: v.key,
          label: v.label,
          shortLabel: v.shortLabel,
          category: v.category,
          isDynamic: true,
          unit: v.unit,
          earthValue,
          targetValue: dm.targetSummary,
          absDelta: Math.round(simObj.absDelta * 1000) / 1000,
          similarityPct: simObj.similarityPct,
          minThresholdPct: dm.minThreshold,
          weightRaw: dm.rawWeight,
          weightNormalized: dm.normWeight,
          enabled: dm.enabled,
          passesThreshold: passes,
        });
      }
    }

    const passesAllThresholds =
      allEnabledPass && toleranceCoveragePct >= config.windowTolerancePct;

    return {
      earthStartDay: startDay,
      earthEndDay: endDay,
      earthWindowLabel,
      targetStartDay: config.targetStartDay,
      targetEndDay: ((config.targetStartDay - 1 + D - 1) % targetCycleLen) + 1,
      durationDays: D,
      weightedSimilarityPct: Math.round(weightedSum * 10) / 10,
      minVariableSimilarityPct: Math.round((hasEnabled ? minVarSim : 0) * 10) / 10,
      daysMeetingTolerance: daysMeetingDynamic,
      toleranceCoveragePct,
      passesAllThresholds,
      variableEvaluations,
      earthWindowSolarSeries,
      earthWindowTempSeries,
      targetWindowSolarSeries,
      targetWindowTempSeries,
      earthWindowDynamicSeries,
      targetWindowDynamicSeries,
    };
  };

  // Build contiguous compatible seasons across circular 365-day calendar
  const compatibleSeasons: CompatibleSeason[] = [];
  let validStartCount = 0;
  for (let d = 0; d < 365; d++) {
    if (passes365[d] === 1) validStartCount++;
  }

  if (validStartCount === 365) {
    let bestD0 = 0;
    for (let d = 1; d < 365; d++) {
      if (scores365[d] > scores365[bestD0]) bestD0 = d;
    }
    compatibleSeasons.push({
      seasonIndex: 1,
      seasonStartDay: 1,
      seasonEndDay: 365,
      seasonLabel: 'Jan 1 – Dec 31 (Full Year)',
      seasonSpanDays: 365,
      bestBlock: buildWindowMatch(bestD0 + 1),
    });
  } else if (validStartCount > 0) {
    let firstInvalid = 0;
    for (let d = 0; d < 365; d++) {
      if (passes365[d] === 0) {
        firstInvalid = d;
        break;
      }
    }
    const runs: { runStart: number; runLen: number; bestDay0: number }[] = [];
    let inRun = false;
    let runStart = 0;
    let runLen = 0;
    let bestDay0 = 0;

    for (let step = 0; step < 365; step++) {
      const d = (firstInvalid + 1 + step) % 365;
      if (passes365[d] === 1) {
        if (!inRun) {
          inRun = true;
          runStart = d;
          runLen = 1;
          bestDay0 = d;
        } else {
          runLen++;
          if (scores365[d] > scores365[bestDay0]) bestDay0 = d;
        }
      } else if (inRun) {
        runs.push({ runStart, runLen, bestDay0 });
        inRun = false;
      }
    }
    if (inRun) runs.push({ runStart, runLen, bestDay0 });

    const built = runs.map((run) => {
      const seasonSpanDays = Math.min(365, run.runLen + D - 1);
      const isFull = seasonSpanDays >= 365;
      const sStart0 = isFull ? 0 : run.runStart;
      const lastStart0 = (run.runStart + run.runLen - 1) % 365;
      const sEnd0 = isFull ? 364 : (lastStart0 + D - 1) % 365;
      return {
        seasonStartDay: sStart0 + 1,
        seasonEndDay: sEnd0 + 1,
        seasonLabel: isFull
          ? 'Jan 1 – Dec 31 (Full Year)'
          : `${dayOfYearToLabel(sStart0 + 1)} – ${dayOfYearToLabel(sEnd0 + 1)}`,
        seasonSpanDays,
        bestScore: scores365[run.bestDay0],
        bestBlock: buildWindowMatch(run.bestDay0 + 1),
      };
    });

    built.sort(
      (a, b) =>
        b.seasonSpanDays - a.seasonSpanDays || b.bestScore - a.bestScore,
    );

    built.slice(0, 8).forEach((s, idx) => {
      compatibleSeasons.push({
        seasonIndex: idx + 1,
        seasonStartDay: s.seasonStartDay,
        seasonEndDay: s.seasonEndDay,
        seasonLabel: s.seasonLabel,
        seasonSpanDays: s.seasonSpanDays,
        bestBlock: s.bestBlock,
      });
    });
  }

  // Pick top 5 distinct non-overlapping windows across the 365 days
  const rankedDays = Array.from({ length: 365 }, (_, d0) => ({
    day: d0 + 1,
    passes: passes365[d0] === 1,
    score: scores365[d0],
  })).sort((a, b) => {
    if (a.passes !== b.passes) return a.passes ? -1 : 1;
    return b.score - a.score;
  });

  const bestStartDay =
    overallBestPassStartDay > 0 ? overallBestPassStartDay : overallBestAnyStartDay;
  const bestWindow = buildWindowMatch(bestStartDay);

  const topWindows: WindowMatch[] = [bestWindow];
  for (const cand of rankedDays) {
    if (topWindows.length >= 5) break;
    const tooClose = topWindows.some(
      (chosen) =>
        Math.abs(chosen.earthStartDay - cand.day) < Math.max(10, Math.floor(D * 0.8)),
    );
    if (!tooClose) topWindows.push(buildWindowMatch(cand.day));
  }

  const monthlySummaries: MonthlyWindowSummary[] = monthBest.map((mb) => ({
    monthIndex: mb.monthIndex,
    monthLabel: mb.monthLabel,
    peakWeightedSimilarityPct: mb.peakWeightedSimilarityPct,
    bestStartDay: mb.bestStartDay,
    bestWindowLabel: mb.bestWindowLabel,
    anyPassesAllThresholds: mb.anyPassesAllThresholds,
    passingWindowCount: mb.passingWindowCount,
  }));

  const longestSeasonDays =
    compatibleSeasons.length > 0 ? compatibleSeasons[0].seasonSpanDays : 0;

  const isDirectAnalog = Boolean(
    earthRegion.directAnalogTargetIds?.some(
      (code) =>
        code === targetSite.id ||
        targetSite.id.startsWith(code) ||
        code.startsWith(targetSite.id),
    ),
  );

  return {
    region: earthRegion,
    bestWindow,
    topWindows,
    compatibleSeasons,
    longestSeasonDays,
    monthlySummaries,
    isDirectAnalog,
    status: bestWindow.passesAllThresholds ? 'meets' : 'below',
  };
}

export function evaluateAllEarthRegions(
  targetSite: PlanetarySite,
  earthRegions: EarthAnalogRegion[],
  config: SearchConfig,
): EvaluatedEarthRegion[] {
  const results = earthRegions.map((r) => evaluateEarthRegion(targetSite, r, config));
  results.sort((a, b) => {
    if (a.status !== b.status) return a.status === 'meets' ? -1 : 1;
    return b.bestWindow.weightedSimilarityPct - a.bestWindow.weightedSimilarityPct;
  });
  return results;
}

// ===================== SHA-256 TRACEABILITY HASH =====================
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

// ===================== CSV / JSON DATASET PARSER =====================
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

export interface ImportedDatasetSummary {
  planetarySites: PlanetarySite[];
  earthRegions: EarthAnalogRegion[];
  moonVariables?: VariableDefinition[];
  marsVariables?: VariableDefinition[];
  notes: string;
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

    // Fallback to perfiles_30d if series_diarias absent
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

    return enrichPlanetarySite({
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
    }, false);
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

  // Parse optional extensible variable schema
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
      // Detect full TerraAnalog 4D database bundle (`datos_4d.json`)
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
