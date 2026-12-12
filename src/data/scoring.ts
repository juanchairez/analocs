import { DAY_TO_MONTH, MONTH_NAMES, dayOfYearToLabel } from './calendar';
import { getVariablesForBody } from './schemas';
import {
  CompatibleSeason,
  EarthAnalogRegion,
  EvaluatedEarthRegion,
  MonthlyWindowSummary,
  PlanetarySite,
  SearchConfig,
  VariableDefinition,
  VariableEvaluation,
  VariableKey,
  WindowMatch,
} from './types';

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

export function evaluateEarthRegion(
  targetSite: PlanetarySite,
  earthRegion: EarthAnalogRegion,
  config: SearchConfig,
): EvaluatedEarthRegion {
  const activeVarsSchema = config.activeVariables ?? getVariablesForBody(targetSite.body);
  const targetCycleLen = Math.max(
    1,
    targetSite.dailySolarFluxWm2.length || (targetSite.body === 'mars' ? 687 : 30),
  );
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
    {
      earthVal: number;
      targetVal: number;
      absDelta: number;
      simPct: number;
      passes: boolean;
      enabled: boolean;
      normW: number;
      rawW: number;
      minThresh: number;
    }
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

    built.sort((a, b) => b.seasonSpanDays - a.seasonSpanDays || b.bestScore - a.bestScore);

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
