/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        base: {
          950: '#070707',
          900: '#101010',
          800: '#191717',
          700: '#2b2726',
          600: '#49413f',
        },
        signal: {
          DEFAULT: '#ff3b30', // vivid PlayDirect red
          dim: '#ff6a2a',
        },
        ember: '#ff9f32', // warm orange highlight
      },
      fontFamily: {
        display: ['"Avenir Next"', '"Segoe UI"', '"Helvetica Neue"', 'sans-serif'],
        body: ['"SF Pro Text"', '"Avenir Next"', '"Segoe UI"', '"Helvetica Neue"', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'monospace'],
      },
      borderRadius: {
        card: '10px',
      },
    },
  },
  plugins: [],
};
