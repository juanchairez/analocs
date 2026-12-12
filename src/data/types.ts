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

export interface PlanetaryTimeInfo {
  destDay: number;
  maxDays: number;
  sol?: number;
  lsDeg?: number;
  phaseOrSeason: string;
  badgeText: string;
}

export interface SearchConfig {
  targetStartDay: number; // 1..cycleDays
  durationDays: number; // D (e.g., 14)
  windowTolerancePct: number; // e.g., 80 (%)
  controls: VariableControlsMap;
  activeVariables?: VariableDefinition[];
}

export interface ImportedDatasetSummary {
  planetarySites: PlanetarySite[];
  earthRegions: EarthAnalogRegion[];
  moonVariables?: VariableDefinition[];
  marsVariables?: VariableDefinition[];
  notes: string;
}
