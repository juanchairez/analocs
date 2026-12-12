# analocs — TerraAnalog 4D Planetary & Terrestrial Analog Platform

**analocs** is a scientific 4D comparative mission-analysis platform built around the **NASA Space Apps** TerraAnalog challenge. It pairs **14 lunar landing targets** (30-day synodic cycle) and **14 Martian landing targets** (687-day orbital cycle / 669 sols, $L_s$ 0°–360°) against **1,000 terrestrial analog regions** (365-day circular calendar) using body-specific planetary feature schemas, real NASA orbital/surface datasets, and interactive 3D/2D visualization directly in the browser.

> **Technical Deep Dive:** See [docs/TECHNICAL_DECISIONS.md](docs/TECHNICAL_DECISIONS.md) for the engineering rationale behind Moon vs. Mars feature differentiation, heterogeneous NASA PDS vs. REST API data access, and client-side rendering/performance solutions.

---

## Key Engineering Highlights

- **Differentiated Planetary Feature Schemas (`src/data/schemas.ts`)**:
  - **Shared Surface & EDL Baseline (4 vars):** Mean slope (`°`), circular azimuth orientation (`0–360°`), RMS surface roughness (`m`), and surface albedo.
  - **Moon (10 vars · 30d Synodic Cycle):** Igneous/ISRU oxide geochemistry (`SiO₂`, `FeO`, `TiO₂`, `Al₂O₃`) paired with extreme radiative/cryogenic swings (`solarFluxWm2`, `minTempK`).
  - **Mars (10 vars · 687d Orbital Cycle):** Aqueous-alteration mineralogy (`clayIndex`, `sulfateIndex`, `carbonateIndex`), subsurface water (`% H₂O`), thermal inertia (`TIU`), and seasonal atmospheric dust optical depth (`dustOpticalDepth`). Missing daily `minTempK` series in the current Mars schema are intentionally excluded from Mars scoring rather than fabricated.
  - **Earth (16 unified vars · 365d Circular Calendar):** Acts as a superset bridge schema so any terrestrial region can be projected onto either the Moon or Mars feature subspace.
- **Unified Multi-Source Data Pipeline (`public/datos_4d.json` + `scripts/prepare-dataset.mjs`)**:
  - Consolidates **375,038 daily profiles** originally extracted from three normalized SQLite databases (`lunar_regions_daily_db.sqlite`, `mars_regions_daily_db.sqlite`, `earth_regions_daily_db.sqlite`) sourced from **NASA PDS** (`LRO LOLA`, `Diviner`, `Lunar Prospector GRS`, `MGS MOLA/TES`, `MRO CRISM`, `Mars Odyssey GRS`, `JPL Horizons DE441`) and Earth observation APIs/tiles (`NASA LaRC POWER`, `SRTM/ETOPO1`, `Macrostrat v2`).
  - Verified pre-build via SHA-256 checksum, schema completeness checks, and level-9 gzip compression (`dist/datos_4d.json.gz`), then decompressed natively in the browser via `DecompressionStream`.
- **Zero-Allocation 4D Sliding-Window Scoring (`src/data/scoring.ts`)**:
  - Evaluates all 1,000 terrestrial regions across 365 circular start days (including Dec→Jan wrap-around) using preallocated `Float64Array`/`Uint8Array` buffers, weighted normalized similarity, per-variable thresholds, and contiguous compatible season detection.
- **Interactive 3D & Geospatial Visualization**:
  - **3D Planetary Viewports (`src/three/PlanetaryViewport.tsx`):** Three.js globes combining NASA LROC/Viking color maps, LOLA/MOLA normal maps, DEM relief displacement, and NASA SVS 4851 starfield with non-blocking procedural canvas fallbacks and software-WebGL adaptation.
  - **Terrestrial Analytics (`src/components/EarthGlobalMap.tsx`):** D3 Web Mercator TopoJSON map with client-side 180×135 IDW spatial interpolation and KDE density fields.
  - **Programmatic & Custom Data Support:** Runtime `window.TerraAnalogEngine` API, CSV/JSON/multi-file importer, and SHA-256 session traceability briefs.

---

## Architecture Overview

```text
src/
├── data/
│   ├── analocsDatabase.ts   # Public barrel exports
│   ├── types.ts             # Domain types, variable controls, 4D window match interfaces
│   ├── schemas.ts           # Moon (10), Mars (10), Earth (16) schemas & mission presets
│   ├── calendar.ts          # 30d lunar / 687d Martian (Sol, Ls°) / 365d Earth calendar math
│   ├── scoring.ts           # Circular azimuth delta & 365-day sliding-window 4D engine
│   ├── parsers.ts           # NASA datos_4d.json / CSV / JSON parsers & SHA-256 hashing
│   └── builtinCatalog.ts    # Built-in fallback planetary & terrestrial catalog
├── services/
│   ├── terraAnalogConnector.ts   # Gzip DecompressionStream loader & window.TerraAnalogEngine
│   └── standaloneDatasetTools.ts # Multi-file CSV/JSON analyzer & standalone bundle exporter
├── three/
│   ├── PlanetaryViewport.tsx     # Three.js Moon/Mars 3D globes, DEM relief, layer-1 pin picking
│   └── proceduralTextures.ts     # Immediate procedural albedo/bump/roughness fallback textures
└── components/                   # LandingSelector, LocationExplorer, ComparativeDashboard,
                                  # EarthGlobalMap (D3), DiurnalCycleChart, GlobalAnalyticsPanel
```

---

## Local Development & Build

**Prerequisites:** Node.js 20+

```bash
# 1. Install dependencies
npm install

# 2. Validate NASA dataset SHA-256, schema, and daily series integrity
npm run validate:data

# 3. Start development server (serves uncompressed public/datos_4d.json)
npm run dev

# 4. Typecheck and build production bundle (validates + builds + gzips datos_4d.json)
npm run lint
npm run build
```

### Optional External Data Configuration

An external JSON or REST endpoint can be configured via environment variables (see `.env.example`):

- `VITE_TERRA_DB_URL`: Public URL returning the `datos_4d.json` schema.
- `VITE_TERRA_API_KEY`: Optional bearer/API key header (never commit private keys for public static deployments).

---

## Deployment

GitHub Actions ([.github/workflows/deploy.yml](.github/workflows/deploy.yml)) validates the dataset, builds with Vite (`base: '/analocs/'` in [vite.config.ts](vite.config.ts)), compresses `dist/datos_4d.json.gz`, and deploys `./dist` to GitHub Pages on pushes to `main`.
