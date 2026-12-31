/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ocean: {
          50: '#f0f7fa',
          100: '#dbeef5',
          200: '#b8dfec',
          300: '#84c6de',
          400: '#49a5c7',
          500: '#2d88ac',
          600: '#236d8f',
          700: '#1f5975',
          800: '#1d4a61',
          900: '#0f2940',
          950: '#081826',
        },
        tealbrand: {
          50: '#effcfb',
          100: '#d6f5f2',
          200: '#b0eae5',
          300: '#7ad8d1',
          400: '#3ebcb5',
          500: '#22a09a',
          600: '#19807e',
          700: '#186666',
          800: '#175253',
          900: '#164445',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
    },
  },
  plugins: [],
};
