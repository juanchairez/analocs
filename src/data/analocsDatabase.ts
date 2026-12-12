/**
 * Public barrel entry point for analocs data models, schemas, calendars,
 * 4D sliding-window scoring, parsers, and built-in catalog.
 */

export type {
  CelestialBodyId,
  CompatibleSeason,
  EarthAnalogRegion,
  EvaluatedEarthRegion,
  ImportedDatasetSummary,
  KnownVariableKey,
  MissionProfilePreset,
  MonthlyWindowSummary,
  PlanetaryOverview,
  PlanetarySite,
  PlanetaryTimeInfo,
  SearchConfig,
  TraceabilityInfo,
  VariableCategory,
  VariableControlState,
  VariableControlsMap,
  VariableDefinition,
  VariableEvaluation,
  VariableKey,
  WindowMatch,
} from './types';

export {
  ALL_BUILTIN_VARIABLES,
  MARS_EXTRA_VARIABLES,
  MISSION_PRESETS,
  PLANETARY_OVERVIEWS,
  VARIABLES,
  createDefaultVariableControls,
  getVariablesForBody,
} from './schemas';

export {
  dayOfYearToLabel,
  getPlanetaryTimeInfo,
  isoDateToDayOfYear,
} from './calendar';

export {
  computeVariableSimilarity,
  evaluateAllEarthRegions,
  evaluateEarthRegion,
} from './scoring';

export {
  computeSha256Hex,
  mapRawVariableKey,
  parseImportedDataset,
  parseTerraAnalogDbPayload,
} from './parsers';

export {
  DEFAULT_EARTH_REGIONS,
  DEFAULT_PLANETARY_SITES,
} from './builtinCatalog';
