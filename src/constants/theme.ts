// src/constants/theme.ts
// Tokens derived from the Orbit brand mark (Omnitrack Orbit Logo):
// lime #D4E84A · violet #9B8FD4 · cream #F5F0DC on #0A0A0A.
// Legacy key names (GREEN/RED/AMBER/GRAY) are kept so call sites stay untouched.

export const BRAND = {
  LIME: '#D4E84A',
  VIOLET: '#9B8FD4',
  CREAM: '#F5F0DC',
  /** Logo ground — the mark's own near-black */
  GROUND: '#0A0A0A',
} as const;

export const COLORS = {
  /** Primary background — app ground */
  BG: '#050505',

  /** Card surface — cream-tinted glass over the ground */
  CARD: 'rgba(245, 240, 220, 0.04)',

  /** Hairline separator */
  BORDER: 'rgba(245, 240, 220, 0.08)',

  /** Accent: success / income / positive delta / primary action (brand lime) */
  GREEN: BRAND.LIME,

  /** Accent: error / expense / destructive (desaturated rose, not brand hue) */
  RED: '#CE8A90',

  /** Accent: warning / pending / budget threshold (desaturated sand) */
  AMBER: '#BFA277',

  /** Accent: info / neutral emphasis / active tab (cream) */
  GRAY: BRAND.CREAM,

  /** Brand secondary accent — AI, informational surfaces */
  VIOLET: BRAND.VIOLET,

  /** Primary text */
  TEXT_PRIMARY: BRAND.CREAM,

  /** Secondary / muted text */
  TEXT_SECONDARY: 'rgba(245, 240, 220, 0.62)',

  /** Tertiary / disabled text */
  TEXT_TERTIARY: 'rgba(245, 240, 220, 0.38)',

  /** Tinted glass fills for accents */
  LIME_WASH: 'rgba(212, 232, 74, 0.14)',
  VIOLET_WASH: 'rgba(155, 143, 212, 0.16)',
  RED_WASH: 'rgba(206, 138, 144, 0.14)',
  AMBER_WASH: 'rgba(191, 162, 119, 0.16)',
  /** Scrim behind modals */
  OVERLAY: 'rgba(0, 0, 0, 0.45)',
} as const;

export const useThemeColors = () => {
  return COLORS;
};

/** Family names as registered by useFonts() in app/_layout.tsx */
export const FONTS = {
  /** Grotesque display face — headers, numbers, wordmark-adjacent text (Space Grotesk) */
  display: 'SpaceGrotesk',
  displayMedium: 'SpaceGrotesk_Medium',
  displaySemiBold: 'SpaceGrotesk_SemiBold',
  displayBold: 'SpaceGrotesk_Bold',

  /** Neutral rounded body face — everything readable (Nunito Sans) */
  body: 'NunitoSans',
  bodyMedium: 'NunitoSans_Medium',
  bodySemiBold: 'NunitoSans_SemiBold',
  bodyBold: 'NunitoSans_Bold',
} as const;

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

/** Texture: fine grain only. The mark's dot grid is ~3-4px at 1254px, sub-pixel in UI. */
export const TEXTURE = {
  grain: '#noise', // assets/noise.png tile, opacity 0.04–0.06
  grainOpacity: 0.05,
  /** Soft radial glows lifted from the mark */
  limeGlow: 'rgba(212, 232, 74, 0.10)',
  violetGlow: 'rgba(155, 143, 212, 0.12)',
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
  fonts: FONTS,
  texture: TEXTURE,
  shadows: SHADOWS,
} as const;

export default theme;
