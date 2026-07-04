/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        base: {
          950: '#0b0d10',
          900: '#12151a',
          800: '#1a1e25',
          700: '#252b34',
          600: '#3a4250',
        },
        signal: {
          DEFAULT: '#5eead4', // teal signal accent - "a game is ready" glow
          dim: '#2dd4bf',
        },
        ember: '#f97350', // secondary accent for favorites/recent
      },
      fontFamily: {
        display: ['"Space Grotesk"', 'sans-serif'],
        body: ['"Inter"', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'monospace'],
      },
      borderRadius: {
        card: '10px',
      },
    },
  },
  plugins: [],
};
