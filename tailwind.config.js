/** @type {import('tailwindcss').Config} */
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
        glass: 'rgba(255, 255, 255, 0.03)',
        'glass-hover': 'rgba(255, 255, 255, 0.05)',
        'glass-border': 'rgba(255, 255, 255, 0.06)',
        'glass-border-active': 'rgba(255, 255, 255, 0.12)',
        primary: '#FFFFFF',
        secondary: 'rgba(255, 255, 255, 0.60)',
        muted: 'rgba(255, 255, 255, 0.35)',
        'accent-green': '#2DD4BF',
        'accent-red': '#FB7185',
        'accent-amber': '#FBBF24',
        'accent-gray': '#F4F4F5',
        'accent-gray-dark': '#A1A1AA',
        'accent-purple': '#A78BFA',
        overlay: 'rgba(0, 0, 0, 0.35)',
        divider: 'rgba(255, 255, 255, 0.04)',
      },
      fontFamily: {
        sans: ['Inter', 'sans-serif'],
      },
      letterSpacing: {
        tightest: '-0.03em',
        tighter: '-0.02em',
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
