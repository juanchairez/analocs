export interface ColorStop {
  t: number; // 0..100
  r: number;
  g: number;
  b: number;
}

// Perceptual similarity ramp: below-threshold amber through teal and blue to optimal green.
export const SIMILARITY_COLOR_STOPS: ColorStop[] = [
  { t: 0, r: 176, g: 96, b: 0 },
  { t: 38, r: 249, g: 171, b: 0 },
  { t: 58, r: 0, g: 123, b: 131 },
  { t: 78, r: 26, g: 115, b: 232 },
  { t: 100, r: 19, g: 115, b: 51 },
];

export function sampleSimilarityRgb(pct: number): [number, number, number] {
  const clamped = Math.max(0, Math.min(100, pct));
  for (let i = 0; i < SIMILARITY_COLOR_STOPS.length - 1; i++) {
    const a = SIMILARITY_COLOR_STOPS[i];
    const b = SIMILARITY_COLOR_STOPS[i + 1];
    if (clamped >= a.t && clamped <= b.t) {
      const f = (clamped - a.t) / Math.max(1e-6, b.t - a.t);
      return [
        Math.round(a.r + (b.r - a.r) * f),
        Math.round(a.g + (b.g - a.g) * f),
        Math.round(a.b + (b.b - a.b) * f),
      ];
    }
  }
  const last = SIMILARITY_COLOR_STOPS[SIMILARITY_COLOR_STOPS.length - 1];
  return [last.r, last.g, last.b];
}

export function sampleSimilarityCss(pct: number, alpha = 1): string {
  const [r, g, b] = sampleSimilarityRgb(pct);
  return alpha >= 1 ? `rgb(${r}, ${g}, ${b})` : `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function needsLightTextOnSimilarity(pct: number): boolean {
  const [r, g, b] = sampleSimilarityRgb(pct);
  // Perceptual luminance threshold for high-contrast WCAG cell labels
  const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  return lum < 0.36;
}

export const HEATMAP_LEGEND_GRADIENT =
  'linear-gradient(90deg, #B06000 0%, #F9AB00 38%, #007B83 58%, #1A73E8 78%, #137333 100%)';
