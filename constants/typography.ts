/** CoogFit brand typography — Exo 2 italic, matching the home wordmark. */
export const fontBrandTitle = 'Exo2_900Black_Italic';
export const fontDisplay = 'Exo2_900Black_Italic';
export const fontLabel = 'Exo2_800ExtraBold_Italic';

/** Headlines, hero titles, stat numbers. */
export const fontTitle = fontDisplay;

/** Labels, buttons, body emphasis, kickers. */
export const fontSport = fontLabel;

/**
 * Exo 2 reads wider/taller than Barlow Condensed at the same px values.
 * Scale preserves the pre-Exo layout without changing container sizing.
 */
const LAYOUT_SCALE = 0.905;

export function typeSize(px: number) {
  return Math.round(px * LAYOUT_SCALE * 2) / 2;
}

export function typeLine(px: number) {
  return Math.round(px * LAYOUT_SCALE * 2) / 2;
}

/** Tighter Android metrics — avoids extra vertical padding with custom fonts. */
export const textMetrics = {
  includeFontPadding: false,
} as const;
