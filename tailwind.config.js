/** @type {import('tailwindcss').Config} */
const token = (name) => `rgb(var(--color-${name}) / <alpha-value>)`;

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    // Escala tipográfica fechada e densa, típica de ERP: 6 tamanhos com altura de linha.
    fontSize: {
      xs: ['11px', '15px'],
      sm: ['12px', '17px'],
      base: ['13px', '19px'],
      lg: ['15px', '21px'],
      xl: ['17px', '24px'],
      '2xl': ['20px', '28px'],
    },
    extend: {
      // Espaçamento: a escala padrão do Tailwind já é múltipla de 4px (p-1 = 4px).
      colors: {
        chrome: { DEFAULT: token('chrome'), hover: token('chrome-hover'), text: token('chrome-text'), muted: token('chrome-muted') },
        canvas: token('canvas'),
        surface: { DEFAULT: token('surface'), muted: token('surface-muted') },
        border: { DEFAULT: token('border'), strong: token('border-strong') },
        text: {
          DEFAULT: token('text'),
          muted: token('text-muted'),
          subtle: token('text-subtle'),
          inverse: token('text-inverse'),
        },
        primary: { DEFAULT: token('primary'), hover: token('primary-hover'), soft: token('primary-soft') },
        ai: { DEFAULT: token('ai'), soft: token('ai-soft'), border: token('ai-border') },
        success: { DEFAULT: token('success'), soft: token('success-soft') },
        warning: { DEFAULT: token('warning'), soft: token('warning-soft') },
        danger: { DEFAULT: token('danger'), soft: token('danger-soft') },
      },
      fontFamily: {
        sans: 'var(--font-sans)',
        mono: 'var(--font-mono)',
      },
      borderRadius: {
        sm: 'var(--radius-sm)',
        md: 'var(--radius-md)',
        lg: 'var(--radius-lg)',
      },
      boxShadow: {
        overlay: 'var(--shadow-overlay)',
      },
      keyframes: {
        'fade-in': { from: { opacity: '0' }, to: { opacity: '1' } },
        'slide-up': { from: { opacity: '0', transform: 'translateY(8px)' }, to: { opacity: '1', transform: 'none' } },
      },
      animation: {
        'fade-in': 'fade-in 150ms ease-out',
        'slide-up': 'slide-up 200ms ease-out',
      },
    },
  },
  plugins: [],
};
