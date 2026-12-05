/** Colors come from CSS variables so themes (dark / light / stage / bonfire) swap at runtime. */
const v = (name) => `rgb(var(--${name}) / <alpha-value>)`;
/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: v('bg'),
        surface: v('surface'),
        raised: v('raised'),
        line: v('line'),
        ink: v('ink'),
        muted: v('muted'),
        accent: v('accent'),
        'accent-ink': v('accent-ink'),
        'accent-hi': v('accent-hi'),
        chord: v('chord'),
        praise: v('praise'),
        worship: v('worship'),
        danger: v('danger'),
        ok: v('ok'),
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        serif: ['Lora', 'Georgia', 'serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'monospace'],
      },
      borderRadius: { xl: '16px', '2xl': '22px' },
      boxShadow: {
        card: 'var(--shadow-md)',
        lift: 'var(--shadow-lg)',
        soft: 'var(--shadow-sm)',
        dock: 'var(--shadow-dock)',
      },
    },
  },
  plugins: [],
};
