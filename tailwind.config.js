/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"IBM Plex Sans Thai"', '"Noto Sans Thai"', 'system-ui', 'sans-serif'],
      },
      colors: {
        ink: '#10243E',
        mut: '#4F6078',
        line: '#D9E1EA',
        edge: '#B9C6D4',
        track: '#E1E8EF',
        ground: '#F3F6F9',
        pale: '#EAF2FA',
        sea: '#0B63B6',
        ash: '#7C8DA3',
        warn: '#B45309',
        brand: {
          50: '#f0f9ff',
          100: '#e0f2fe',
          200: '#bae6fd',
          300: '#7dd3fc',
          400: '#38bdf8',
          500: '#0284c7',
          600: '#0369a1',
          700: '#075985',
          800: '#0c4a6e',
          900: '#082f49',
        }
      }
    },
  },
  plugins: [],
}
