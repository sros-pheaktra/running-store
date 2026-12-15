/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          black: '#0F1115',
          slate: '#1E242B',
          volt: '#A3E635',
          orange: '#FF5500',
        },
      },
    },
  },
  plugins: [],
};