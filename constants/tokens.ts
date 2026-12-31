/** Layout tokens — pair with AppPalette from WorkoutContext. */
export const spacing = {
  xs: 6,
  sm: 10,
  md: 16,
  lg: 20,
  xl: 24,
  xxl: 32,
} as const;

export const radii = {
  sm: 14,
  md: 20,
  lg: 26,
  xl: 32,
  pill: 999,
  cardA: { topRight: 54, bottomLeft: 38 },
  cardB: { topLeft: 26, bottomRight: 28 },
} as const;

export const elevation = {
  card: {
    shadowOpacityDark: 0.44,
    shadowOpacityLight: 0.14,
    shadowRadius: 26,
    shadowOffset: { width: 0, height: 16 },
    elevation: 9,
  },
  soft: {
    shadowOpacityDark: 0.34,
    shadowOpacityLight: 0.08,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 10 },
    elevation: 5,
  },
} as const;
