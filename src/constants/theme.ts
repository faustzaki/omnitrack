// src/constants/theme.ts
export const COLORS = {
  /** Primary background — near-black */
  BG: '#050505',

  /** Card surface — subtle white overlay for glassmorphism */
  CARD: 'rgba(255, 255, 255, 0.03)',

  /** Border — barely-visible separator (softer 0.06 instead of 0.08) */
  BORDER: 'rgba(255, 255, 255, 0.06)',

  /** Accent: success / income / positive delta (Muted Teal/Green) */
  GREEN: '#2DD4BF',

  /** Accent: error / expense / negative delta (Soft Rose/Red) */
  RED: '#FB7185',

  /** Accent: warning / pending / budget threshold (Muted Amber) */
  AMBER: '#FBBF24',

  /** Accent: info / link / active tab (Metallic Gray) */
  GRAY: '#E4E4E7',

  /** Primary text */
  TEXT_PRIMARY: '#FFFFFF',

  /** Secondary / muted text */
  TEXT_SECONDARY: 'rgba(255, 255, 255, 0.60)',

  /** Tertiary / disabled text */
  TEXT_TERTIARY: 'rgba(255, 255, 255, 0.38)',
} as const;

export const useThemeColors = () => {
  return COLORS;
};

export const SPACING = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
  xxl_48: 48, // Fallback if someone used it
} as const;

export const RADIUS = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  full: 9999,
} as const;

export const FONT_SIZE = {
  xs: 11,
  sm: 13,
  md: 15,
  lg: 17,
  xl: 22,
  xxl: 28,
  display: 34,
} as const;

export const SHADOWS = {
  card: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
    elevation: 8,
  },
  glow: (color: string) => ({
    shadowColor: color,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.4,
    shadowRadius: 16,
    elevation: 12,
  }),
} as const;

const theme = {
  colors: COLORS,
  spacing: SPACING,
  radius: RADIUS,
  fontSize: FONT_SIZE,
  shadows: SHADOWS,
} as const;

export default theme;
