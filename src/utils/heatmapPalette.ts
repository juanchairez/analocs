export interface ColorStop {
  t: number; // 0..100
  r: number;
  g: number;
  b: number;
}

// Calibrated 6-stop perceptual ramp: Deep Salmon (low) -> Salmon -> Rose-Mauve -> Soft Lilac -> Lilac -> Deep Violet-Lilac (optimal)
export const SIMILARITY_COLOR_STOPS: ColorStop[] = [
  { t: 0, r: 200, g: 67, b: 54 },    // #C84336 (0%)
  { t: 38, r: 250, g: 128, b: 114 }, // #FA8072 (38%)
  { t: 58, r: 230, g: 164, b: 180 }, // #E6A4B4 (58%)
  { t: 74, r: 196, g: 181, b: 253 }, // #C4B5FD (74%)
  { t: 88, r: 139, g: 92, b: 246 },  // #8B5CF6 (88%)
  { t: 100, r: 91, g: 33, b: 182 },  // #5B21B6 (100%)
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
  'linear-gradient(90deg, #C84336 0%, #FA8072 38%, #E6A4B4 58%, #C4B5FD 74%, #8B5CF6 88%, #5B21B6 100%)';
