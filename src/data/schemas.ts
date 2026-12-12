import {
  CelestialBodyId,
  MissionProfilePreset,
  PlanetaryOverview,
  VariableCategory,
  VariableControlsMap,
  VariableDefinition,
} from './types';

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
      dustOpticalDepth: { enabled: true, weight: 0.2, minThreshold: 60 },
      subsurfaceWaterPct: { enabled: true, weight: 0.12, minThreshold: 55 },
    },
  },
];
