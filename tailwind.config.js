/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        lv: {
          bg: 'var(--lv-bg)',
          panel: 'var(--lv-panel)',
          card: 'var(--lv-card)',
          'card-hover': 'var(--lv-card-hover)',
          line: 'var(--lv-line)',
          text: 'var(--lv-text)',
          'text-2': 'var(--lv-text-2)',
          muted: 'var(--lv-muted)',
          accent: 'var(--lv-accent-text)',
          positive: 'var(--lv-positive)',
          negative: 'var(--lv-negative)',
        },
        discord: {
          blurple: '#3346ff',
          dark: '#14141b',
          darker: '#0b0b10',
          darkest: '#0b0b10',
          success: '#7ee0a8',
          error: '#ff8a8a',
          warning: '#FEE75C',
          muted: '#8b8c99',
        },
      },
      fontFamily: {
        sans: ['"SN Pro Variable"', 'system-ui', '-apple-system', 'sans-serif'],
      },
    },
  },
  plugins: [],
}
