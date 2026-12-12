import { CelestialBodyId, PlanetaryTimeInfo } from './types';

export const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTH_DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

export const DAY_TO_MONTH: number[] = (() => {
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

/** Synthesize cyclical lunar time series for fallback/CSV normalization when daily arrays are omitted. */
export function buildMoonCycle(
  solarPeak: number,
  polarContinuousFloor: number,
  minTempNightK: number,
  maxTempDayK: number,
  phaseShift = 0,
): { solar: number[]; temp: number[] } {
  const solar: number[] = [];
  const temp: number[] = [];
  for (let d = 0; d < 30; d++) {
    const phase = ((d + phaseShift) / 30) * Math.PI * 2;
    const rawIllum = Math.max(0, Math.sin(phase));
    const s =
      polarContinuousFloor > 0
        ? polarContinuousFloor + (solarPeak - polarContinuousFloor) * (0.5 + 0.5 * Math.sin(phase))
        : solarPeak * rawIllum;
    const t = minTempNightK + (maxTempDayK - minTempNightK) * Math.pow(s / Math.max(solarPeak, 1), 0.75);
    solar.push(Math.round(s * 10) / 10);
    temp.push(Math.round(t * 10) / 10);
  }
  return { solar, temp };
}

/** Synthesize 687-day Martian orbital cycle for fallback/CSV normalization when daily arrays are omitted. */
export function buildMarsCycle(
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
    const ecc = 0.093 * Math.cos(theta - 1.1);
    const s = Math.max(75, meanSolar + ampSolar * Math.sin(theta) + ampSolar * 0.35 * ecc);
    const t = minTempWinterK + (maxTempSummerK - minTempWinterK) * (0.5 + 0.5 * Math.sin(theta - 0.25));
    solar.push(Math.round(s * 10) / 10);
    temp.push(Math.round(t * 10) / 10);
  }
  return { solar, temp };
}

/** Synthesize 365-day terrestrial annual cycle for fallback/CSV normalization when daily arrays are omitted. */
export function buildEarthCycle(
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
    const peakDay = isSouth ? 355 : 172;
    const angle = ((d - peakDay) / 365) * Math.PI * 2;
    const weatherRipple =
      Math.sin(d * 0.42 + seed) * (seasonalAmpSolar * 0.09) + Math.cos(d * 0.19 + seed * 1.7) * 6;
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
