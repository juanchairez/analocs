# Decisiones Técnicas y Soluciones de Ingeniería — `analocs` (TerraAnalog 4D)

Este documento resume las decisiones de diseño de *features*, las consideraciones de acceso e integración de bases de datos planetarias/terrestres, y las soluciones técnicas implementadas en el frontend para procesar y visualizar los datos sin backend dedicado.

---

## 1. Selección y diferenciación de *features*: Luna vs. Marte vs. Tierra

El núcleo del problema científico consiste en comparar sitios objetivo en la **Luna** y **Marte** contra **1,000 regiones terrestres** para identificar análogos de entrenamiento y ensayo de misiones. Usar un único vector de variables idéntico para ambos cuerpos distorsionaría la similitud física; por ello se diseñaron esquemas diferenciados por cuerpo (`src/data/schemas.ts` y `esquema_variables` en `datos_4d.json`):

### 1.1 Base común de ingeniería de superficie (4 variables compartidas)
Ambas matrices comparten restricciones mecánicas y ópticas de aterrizaje (EDL) y movilidad de rover:
- `pendiente_deg` (`slopeDeg`, °): pendiente media del terreno (`maxScale = 18°`).
- `azimut_deg` (`azimuthDeg`, 0–360°): orientación de ladera evaluada con **distancia angular circular** (`min(|Δ| % 360, 360 - |Δ| % 360)`), evitando saltos artificiales entre 359° y 1°.
- `rms_m` (`rmsRoughnessM`, m): rugosidad superficial a escala métrica.
- `albedo` (0–1): reflectancia óptica superficial (estática en la Luna; tratada como dinámica estacional en Marte por variación de polvo/escarcha).

### 1.2 Features específicos de la Luna (10 variables · ciclo sinódico de 30 días)
En un cuerpo sin atmósfera ni alteración acuosa reciente, los diferenciadores críticos son la **litología ígnea** (para distinguir *highlands* anortosíticos vs. basaltos de *mare* ricos en ilmenita para ISRU) y los **extremos radiativos/criogénicos**:
- **Composición por óxidos**: `sio2_pct`, `feo_pct`, `tio2_pct`, `al2o3_pct`.
- **Dinámica extrema (30 días)**: `flujo_solar_wm2` (`maxScale = 1400 W/m²` en PDS) y `temp_min_k` (`minTempK`, capturando caídas criogénicas en cráteres polares).

### 1.3 Features específicos de Marte (10 variables · ciclo orbital de 687 días / 669 soles)
En Marte los óxidos globales pierden poder discriminante frente a la **historia de alteración acuosa**, el **hielo subsuperficial** y la **dinámica atmósfera-polvo**:
- **Mineralogía de alteración acuosa**: `indice_arcillas` (`clayIndex`), `indice_sulfatos` (`sulfateIndex`), `indice_carbonatos` (`carbonateIndex`).
- **Volátiles y termofísica**: `agua_subsuelo_pct` (`subsurfaceWaterPct`, % H₂O), `inercia_termica_tiu` (`thermalInertiaTiu`, TIU) y `polvo_dod` (`dustOpticalDepth`, τ).
- **Acoplamiento temporal**: series de 687 días alineadas con longitud solar marciana (`ls_deg` 0°–360°) y `sol_my26`.

### 1.4 Tierra como esquema *superset* puente (16 variables · 365 días)
Las **1,000 regiones terrestres** almacenan las 16 variables unificadas (topografía + 4 óxidos lunares + 3 índices minerales marcianos + dinámicas solares, térmicas, hídricas y de polvo). Esto permite evaluar cualquier región terrestre contra el subespacio de 10 variables de la Luna o el de 10 variables de Marte sin imputaciones cruzadas.

---

## 2. Consideraciones de acceso a las bases de datos

Una decisión clave del proyecto fue cómo acceder a fuentes con arquitecturas y formatos incompatibles entre sí:

| Dominio | Fuentes reales | Forma de acceso y formato | Limitaciones técnicas consideradas |
| :--- | :--- | :--- | :--- |
| **Tierra (1,000 regiones)** | **NASA LaRC POWER** (CERES/MODIS/MERRA-2 2001–2024), **SRTM/ETOPO1**, **Macrostrat API v2** | APIs REST JSON (`power.larc.nasa.gov`, `macrostrat.org`) y *elevation tiles* PNG (`z12`) parametrizados por `lat/lon`. | Diferentes resoluciones espaciales (~32 m en DEM SRTM vs. `0.5° × 0.625°` en climatología POWER) y límites de tasa (*rate limits*) si se consultaran en vivo por cada usuario. |
| **Luna (14 sitios)** | **NASA PDS**: LRO LOLA GDR (16 ppd), LRO Diviner Nivel 3, Lunar Prospector GRS, JPL Horizons DE441 | Productos archivísticos científicos (GDR, mapas globales y efemérides), no una API REST diaria uniforme. | Archivos pesados, distintos sistemas de referencia y cobertura temporal de 30 días sinódicos incompatible con el año terrestre de 365 días. |
| **Marte (14 sitios)** | **NASA PDS**: MGS MOLA MEG128 (463 m/px), MRO CRISM MRDR, MGS TES (TIU y DOD 687d), Mars Odyssey GRS | Rasters planetarios y tablas espectrales de múltiples misiones distribuidas en nodos PDS. | Escalas y cadencias heterogéneas; además, el esquema marciano actual **no incluye serie diaria homogénea de `temp_min_k`**. |

### Decisiones derivadas del acceso a datos
1. **Unificación ETL offline en 3 bases SQLite + exportación estática versionada**: En lugar de consultar NASA PDS o APIs externas en tiempo real desde el navegador (inviable por latencia, CORS, peso de rasters y límites de API), las fuentes se normalizaron en tres bases SQLite (`lunar_regions_daily_db.sqlite`, `mars_regions_daily_db.sqlite`, `earth_regions_daily_db.sqlite` = **375,038 perfiles diarios combinados**) y se exportaron a `public/datos_4d.json`.
2. **Política de no fabricación (*No-Fabrication Principle*)**: Cuando el dataset real de Marte no cuenta con serie diaria de `temp_min_k`, `scripts/prepare-dataset.mjs` y `parseTerraAnalogDbPayload` en `src/data/parsers.ts` la excluyen del cálculo marciano en lugar de generar ciclos sintéticos que engañen al usuario.
3. **Trazabilidad verificable por registro**: Cada región terrestre conserva sus URLs oficiales de origen, hashes `SHA-256` por fuente y advertencias explícitas de limitaciones físicas no reducibles por datos satelitales (gravedad `1g` vs. `0.165g`/`0.379g`, presión atmosférica terrestre y radiación).

---

## 3. Soluciones técnicas de la página al mostrar y calcular los datos

Para entregar una experiencia interactiva en **GitHub Pages (hosting 100% estático)** con 18.18 MB de series temporales sin servidor backend, se implementaron las siguientes soluciones:

1. **Compresión Gzip en build y descompresión nativa en el navegador**:
   - `scripts/prepare-dataset.mjs` valida el hash SHA-256 del archivo fuente, verifica el conteo de días (30 / 687 / 365) y la consistencia contra `esquema_variables`, genera `dist/datos_4d.json.gz` (nivel 9) y elimina el JSON sin comprimir de `dist/`.
   - En runtime, `src/services/terraAnalogConnector.ts` detecta los bytes mágicos gzip (`0x1f 0x8b`) y descomprime el flujo en el navegador mediante `DecompressionStream('gzip')`, con respaldo local automático si el dataset externo no responde.

2. **Motor de búsqueda 4D por ventana deslizante sin asignaciones en el bucle interno**:
   - `evaluateEarthRegion` (`src/data/scoring.ts`) evalúa las 1,000 regiones terrestres a lo largo de los 365 días para cualquier ventana de `D` días (con *wrap* circular diciembre → enero).
   - Las series se preextraen a arreglos tipados `Float64Array` y `Uint8Array` antes de iterar, evitando asignaciones de memoria por día/región. Además, en `ComparativeDashboard.tsx`, el escaneo completo se ejecuta de forma diferida al lanzar la búsqueda (*deferred search*) para mantener fluida la edición de pesos y umbrales.

3. **Renderizado 3D progresivo y resiliente en WebGL (`src/three/PlanetaryViewport.tsx`)**:
   - **Carga no bloqueante**: la esfera 3D arranca inmediatamente con texturas procedurales generadas en Canvas (`src/three/proceduralTextures.ts`) mientras descarga en segundo plano los mapas reales de NASA (color LROC/Viking, normales LOLA/MOLA, desplazamiento DEM y campo estelar SVS 4851) respetando `import.meta.env.BASE_URL`.
   - **Adaptación a GPU por software**: `detectSoftwareWebGL()` inspecciona `WEBGL_debug_renderer_info`; si detecta renderizadores por software (`SwiftShader`, `llvmpipe`), reduce teselación (128×64 vs. 256×128), desactiva sombras/antialiasing y regula el ritmo de cuadros con `fenceSync` para evitar congelamientos.
   - **Selección de sitios en 3D**: los marcadores superficiales viven en una capa dedicada de Three.js (`layer 1`) con *hit proxies* invisibles para hacer *raycasting* preciso sin intersectar la malla de alta teselación del planeta.

4. **Mapa geoespacial D3 con campos interpolados (`src/components/EarthGlobalMap.tsx`)**:
   - Proyecta los resultados de similitud sobre una topología `world-atlas/countries-110m.json` en Web Mercator y calcula en cliente un campo continuo sobre una grilla de `180 × 135` mediante **interpolación espacial IDW** y **densidad KDE**, permitiendo alternar entre similitud ponderada, robustez mínima y cobertura temporal.

5. **Extensibilidad en cliente y auditoría criptográfica de sesión**:
   - `window.TerraAnalogEngine` permite registrar nuevas variables en runtime y disparar búsquedas programáticas, mientras `App.tsx` recalcula mediante Web Crypto (`crypto.subtle.digest('SHA-256')`) un hash de trazabilidad de la configuración y exportación (*Mission Brief* JSON).
