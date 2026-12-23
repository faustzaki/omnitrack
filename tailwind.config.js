/** @type {import('tailwindcss').Config} */
// Tokens from the Orbit brand mark: lime #D4E84A · violet #9B8FD4 · cream #F5F0DC on #0A0A0A.
// Legacy class names (accent-green/red/amber/gray, glass-*) are preserved so existing
// className strings keep working — only the values moved to the new palette.
module.exports = {
  content: [
    "./app/**/*.{js,jsx,ts,tsx}",
    "./src/**/*.{js,jsx,ts,tsx}"
  ],
  presets: [require("nativewind/preset")],
  theme: {
    extend: {
      colors: {
        background: '#050505',
        'background-secondary': '#0A0A0A',
        surface: '#0E0E0E',
        'surface-raised': '#161616',

        glass: 'rgba(245, 240, 220, 0.04)',
        'glass-hover': 'rgba(245, 240, 220, 0.07)',
        'glass-border': 'rgba(245, 240, 220, 0.08)',
        'glass-border-active': 'rgba(212, 232, 74, 0.35)',

        primary: '#F5F0DC',
        secondary: 'rgba(245, 240, 220, 0.62)',
        muted: 'rgba(245, 240, 220, 0.38)',

        'brand-lime': '#D4E84A',
        'brand-violet': '#9B8FD4',
        cream: '#F5F0DC',
        'lime-wash': 'rgba(212, 232, 74, 0.14)',
        'violet-wash': 'rgba(155, 143, 212, 0.16)',

        'accent-green': '#D4E84A',
        'accent-red': '#CE8A90',
        'accent-amber': '#BFA277',
        'accent-gray': '#F5F0DC',
        'accent-gray-dark': 'rgba(245, 240, 220, 0.55)',
        'accent-purple': '#9B8FD4',

        overlay: 'rgba(0, 0, 0, 0.45)',
        divider: 'rgba(245, 240, 220, 0.05)',
      },
      fontFamily: {
        sans: ['NunitoSans', 'sans-serif'],
        display: ['SpaceGrotesk', 'sans-serif'],
      },
      letterSpacing: {
        tightest: '-0.02em',
        tighter: '-0.015em',
        tight: '-0.01em',
        normal: '0',
      },
      borderRadius: {
        sm: '12px',
        md: '16px',
        lg: '20px',
        xl: '28px',
      }
    },
  },
  plugins: [],
}
