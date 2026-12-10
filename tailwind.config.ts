import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: { DEFAULT: '#0b0b12', soft: '#2a2a3a', muted: '#6b6b80' },
        canvas: { DEFAULT: '#f7f6f3', card: '#ffffff', line: '#e8e6e0' },
        brand: {
          50: '#eef0ff',
          100: '#e0e4ff',
          200: '#c7ccff',
          500: '#5b5bd6',
          600: '#4a46c4',
          700: '#3b37a3',
          900: '#1e1b4b',
        },
        accent: { DEFAULT: '#c8a24a', soft: '#f5ecd2' },
        ok: '#1f9d6b',
        warn: '#c27a12',
        danger: '#c2410c',
      },
      borderRadius: { xl: '0.875rem', '2xl': '1.125rem' },
      boxShadow: {
        card: '0 1px 2px rgba(11,11,18,0.04), 0 4px 16px rgba(11,11,18,0.04)',
        pop: '0 8px 30px rgba(11,11,18,0.12)',
      },
      fontFamily: {
        sans: ['var(--font-inter)', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
};

export default config;
