/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        navy: {
          900: '#102A43',
          800: '#1B3B5A',
          700: '#244A6E',
        },
        brand: {
          blue: '#00BAF2',
          blueDark: '#0086B3',
          blueSoft: '#E6F8FE',
        },
        ink: {
          primary: '#172B4D',
          secondary: '#62748A',
          muted: '#8898AA',
        },
        surface: {
          canvas: '#F5F7FA',
          card: '#FFFFFF',
          subtle: '#F8FAFC',
          border: '#E5EAF0',
        },
        status: {
          success: '#16845B',
          successSoft: '#E8F5EF',
          warning: '#D99024',
          warningSoft: '#FEF6E7',
          error: '#D94B4B',
          errorSoft: '#FDECEC',
        },
      },
      fontFamily: {
        sans: ['Inter', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      boxShadow: {
        card: '0 1px 2px rgba(16, 42, 67, 0.04)',
        elevated: '0 4px 12px rgba(16, 42, 67, 0.08)',
      },
    },
  },
  plugins: [],
};
