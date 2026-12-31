/** Cougar PNG intrinsic ratio (577×336). */
export const COUGAR_ASPECT = 577 / 336;

/**
 * Frozen lockup proportions — tuned at 353px band width
 * (e.g. iPhone 15 content area with 20px horizontal padding).
 * COOG, FIT, and cougar scale together; do not change one dimension in isolation.
 */
export const COOGFIT_LOCKUP_SPEC = {
  designBandWidth: 353,
  stretch: 0.81,

  wordFontSize: 46,
  wordLineHeight: 44,

  cougarHeight: 78,
  cougarRotateDeg: -12,

  coogMarginBelow: 4,
  cougarMarginVertical: 8,
  cougarLanePad: 4,
  fitMarginAbove: 4,

  coogNudgeX: -7,
  fitNudgeX: 2,

  skewXDeg: -10,

  textShadowRadius: 5,
  textShadowOffsetY: 1,
} as const;

/** Total design-time stack height before responsive scale. */
export function getCoogFitLockupDesignHeight(): number {
  const s = COOGFIT_LOCKUP_SPEC;
  const cougarLane = s.cougarHeight + s.cougarLanePad;
  return (
    s.wordLineHeight +
    s.coogMarginBelow +
    s.cougarMarginVertical +
    cougarLane +
    s.cougarMarginVertical +
    s.fitMarginAbove +
    s.wordLineHeight
  );
}

/** Width ÷ height of the full lockup at design size. */
export const COOGFIT_LOCKUP_ASPECT =
  COOGFIT_LOCKUP_SPEC.designBandWidth / getCoogFitLockupDesignHeight();

export function getCoogFitLockupScale(containerWidth: number): number {
  if (containerWidth <= 0) return 1;
  return containerWidth / COOGFIT_LOCKUP_SPEC.designBandWidth;
}
