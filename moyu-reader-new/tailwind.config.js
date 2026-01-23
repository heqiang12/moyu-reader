
/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./index.html",
    "./src/**/*.{vue,js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'Noto Sans SC', 'system-ui', 'sans-serif'],
      },
      colors: {
        // Light Mode
        surface: '#FFFFFF',
        background: '#F8FAFC', // Slate-50
        
        // Dark Mode
        'dark-surface': 'rgba(30, 41, 59, 0.9)', // Slate-800 + Opacity
        'dark-bg': '#0F172A', // Slate-900
        
        // Brand
        primary: {
          DEFAULT: '#6366F1', // Indigo-500
          hover: '#4F46E5',  // Indigo-600
          dark: '#818CF8'     // Indigo-400
        }
      }
    },
  },
  plugins: [],
}
