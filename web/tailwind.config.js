/** Colours come from CSS variables in src/styles.css so light and dark themes share one set of tokens. */
const v = (name) => `rgb(var(--${name}) / <alpha-value>)`;
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: ['class', '[data-theme="dark"]'],
  theme: {
    extend: {
      colors: {
        bg: v('bg'),
        surface: v('surface'),
        sunken: v('sunken'),
        ink: v('ink'),
        ink2: v('ink-2'),
        muted: v('muted'),
        line: v('line'),
        accent: v('accent'),
        'accent-strong': v('accent-strong'),
        'accent-soft': v('accent-soft'),
        amber: v('amber'),
        'amber-soft': v('amber-soft'),
        danger: v('danger'),
        'danger-soft': v('danger-soft'),
        info: v('info'),
        'info-soft': v('info-soft'),
        rail: v('rail'),
        'rail-ink': v('rail-ink'),
      },
      fontFamily: {
        sans: ['"IBM Plex Sans"', 'system-ui', 'sans-serif'],
        mono: ['"IBM Plex Mono"', 'ui-monospace', 'monospace'],
      },
      borderRadius: { DEFAULT: '6px', lg: '10px' },
      boxShadow: {
        card: '0 1px 0 rgb(var(--line) / 0.6), 0 1px 2px rgb(16 35 28 / 0.04)',
        lift: '0 8px 24px -12px rgb(16 35 28 / 0.25)',
      },
    },
  },
  plugins: [],
};
