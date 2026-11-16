import { createHash } from 'node:crypto';
import { gzipSync, gunzipSync } from 'node:zlib';
import { readFile, stat, unlink, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = resolve(fileURLToPath(new URL('..', import.meta.url)));
const sourcePath = resolve(projectRoot, 'public', 'datos_4d.json');
const checksumPath = resolve(projectRoot, 'scripts', 'nasa-dataset.sha256');
const distPath = resolve(projectRoot, 'dist', 'datos_4d.json');
const compressedPath = `${distPath}.gz`;

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function validateSite(site, expectedDays, label, requiredSeries) {
  assert(isRecord(site), `${label}: record must be an object.`);
  assert(typeof site.id === 'string' && site.id.length > 0, `${label}: missing id.`);
  assert(site.calendar_days === expectedDays, `${label}: expected ${expectedDays} calendar days.`);
  assert(
    Array.isArray(site.coords) &&
      site.coords.length === 2 &&
      site.coords.every((coordinate) => typeof coordinate === 'number' && Number.isFinite(coordinate)) &&
      site.coords[0] >= -90 &&
      site.coords[0] <= 90 &&
      site.coords[1] >= -180 &&
      site.coords[1] <= 180,
    `${label}: coordinates must contain two finite numbers.`,
  );
  assert(isRecord(site.estaticas), `${label}: missing static metrics.`);
  for (const [key, value] of Object.entries(site.estaticas)) {
    assert(typeof value === 'number' && Number.isFinite(value), `${label}: ${key} is not finite.`);
  }

  assert(isRecord(site.series_diarias), `${label}: missing daily series.`);
  for (const [key, values] of Object.entries(site.series_diarias)) {
    assert(Array.isArray(values), `${label}: ${key} must be an array.`);
    assert(values.length === expectedDays, `${label}: ${key} must have ${expectedDays} values.`);
    for (const value of values) {
      assert(
        (typeof value === 'number' && Number.isFinite(value)) || typeof value === 'string',
        `${label}: ${key} contains a non-finite or unsupported value.`,
      );
    }
  }

  for (const key of requiredSeries) {
    assert(
      Array.isArray(site.series_diarias[key]) &&
        site.series_diarias[key].every((value) => typeof value === 'number' && Number.isFinite(value)),
      `${label}: required numeric series ${key} is missing or invalid.`,
    );
  }
}

async function validateSource() {
  const source = await readFile(sourcePath);
  const expectedHash = (await readFile(checksumPath, 'utf8')).trim().toUpperCase();
  const actualHash = createHash('sha256').update(source).digest('hex').toUpperCase();
  assert(/^[A-F0-9]{64}$/.test(expectedHash), 'Dataset checksum file must contain one SHA-256 hash.');
  assert(actualHash === expectedHash, `NASA dataset SHA-256 mismatch: expected ${expectedHash}, got ${actualHash}.`);

  const dataset = JSON.parse(source.toString('utf8'));
  assert(isRecord(dataset) && isRecord(dataset.targets), 'NASA export must include a targets object.');
  assert(Array.isArray(dataset.earth_candidates), 'NASA export must include earth_candidates.');

  const targets = Object.values(dataset.targets);
  const moonSites = targets.filter((site) => site.body === 'moon');
  const marsSites = targets.filter((site) => site.body === 'mars');
  assert(moonSites.length === 14, `Expected 14 lunar sites, got ${moonSites.length}.`);
  assert(marsSites.length === 14, `Expected 14 Martian sites, got ${marsSites.length}.`);
  assert(targets.length === moonSites.length + marsSites.length, 'Unexpected planetary body in targets.');
  assert(dataset.earth_candidates.length === 1000, `Expected 1000 Earth regions, got ${dataset.earth_candidates.length}.`);

  const schemas = dataset.esquema_variables;
  assert(isRecord(schemas), 'NASA export must include per-body variable schemas.');
  for (const [index, site] of moonSites.entries()) {
    validateSite(site, 30, `Moon site ${index + 1}`, ['flujo_solar_wm2', 'temp_min_k']);
  }
  for (const [index, site] of marsSites.entries()) {
    validateSite(site, 687, `Mars site ${index + 1}`, ['flujo_solar_wm2', 'polvo_dod']);
  }
  for (const [index, site] of dataset.earth_candidates.entries()) {
    validateSite(site, 365, `Earth region ${index + 1}`, ['flujo_solar_wm2', 'temp_min_k']);
  }

  for (const [body, sites] of [['moon', moonSites], ['mars', marsSites]]) {
    const schema = schemas[body];
    assert(Array.isArray(schema) && schema.length > 0, `Missing ${body} variable schema.`);
    for (const site of sites) {
      for (const variable of schema) {
        assert(
          isRecord(variable) &&
            typeof variable.key === 'string' &&
            (Object.hasOwn(site.estaticas, variable.key) || Object.hasOwn(site.series_diarias, variable.key)),
          `${body} site ${site.id}: schema variable ${isRecord(variable) ? variable.key : 'unknown'} has no source value.`,
        );
      }
    }
  }

  return { source, dataset, actualHash };
}

const command = process.argv[2];
if (command === 'validate') {
  const { source, actualHash, dataset } = await validateSource();
  console.log(
    `NASA dataset valid: 14 Moon, 14 Mars, 1000 Earth; ${source.length.toLocaleString()} bytes; SHA-256 ${actualHash}.`,
  );
} else if (command === 'compress') {
  const { source, actualHash } = await validateSource();
  const builtDataset = await readFile(distPath);
  assert(builtDataset.equals(source), 'Vite output differs from the validated NASA source.');

  const compressed = gzipSync(source, { level: 9 });
  const restored = gunzipSync(compressed);
  assert(restored.equals(source), 'Gzip output does not reproduce the source dataset exactly.');
  assert(
    createHash('sha256').update(restored).digest('hex').toUpperCase() === actualHash,
    'Gzip round-trip SHA-256 mismatch.',
  );
  await writeFile(compressedPath, compressed);
  await unlink(distPath);

  const sourceSize = (await stat(sourcePath)).size;
  console.log(
    `Compressed NASA dataset: ${sourceSize.toLocaleString()} -> ${compressed.length.toLocaleString()} bytes; removed uncompressed production copy.`,
  );
} else {
  throw new Error('Usage: node scripts/prepare-dataset.mjs <validate|compress>');
}
