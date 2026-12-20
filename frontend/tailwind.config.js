/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        navy: {
          900: '#002970',
          800: '#172B75',
          700: '#007FC4',
        },
        brand: {
          cyan: '#00BAF2',
          deepBlue: '#002970',
          secondaryBlue: '#172B75',
          midBlue: '#007FC4',
          lightCyan: '#E6F8FE',
          pale: '#F2FAFD',
          blue: '#00BAF2',
          blueDark: '#007FC4',
          blueSoft: '#E6F8FE',
        },
        ink: {
          primary: '#172B4D',
          secondary: '#718096',
          muted: '#718096',
        },
        surface: {
          canvas: '#F2FAFD',
          card: '#FFFFFF',
          subtle: '#F2FAFD',
          border: '#E5EDF3',
        },
        status: {
          success: '#16845B',
          successSoft: '#E8F5EF',
          warning: '#007FC4',
          warningSoft: '#E6F8FE',
          error: '#DC4545',
          errorSoft: '#FDECEC',
        },
      },
      fontFamily: {
        sans: ['Manrope', 'Inter', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      boxShadow: {
        card: '0 2px 10px rgba(0, 41, 112, 0.05)',
        elevated: '0 12px 32px rgba(0, 41, 112, 0.14)',
      },
    },
  },
  plugins: [],
};
