// Developed by Builtify.

/**
 * @vomp/config/tailwind/preset
 *
 * Shared Tailwind preset for all VOMP apps + packages/ui.
 * Ported from `stitch_venue_on_my_plate/home/code.html`.
 *
 * Per copilot-instructions §5: this is the single source of design tokens.
 * Don't override colors / fonts / spacing locally — extend this preset instead.
 */

/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        // Brand palette (from stitch theme)
        background: '#fcf9f8',
        surface: '#fcf9f8',
        'surface-bright': '#fcf9f8',
        'surface-dim': '#dcd9d9',
        'surface-container-lowest': '#ffffff',
        'surface-container-low': '#f6f3f2',
        'surface-container': '#f0eded',
        'surface-container-high': '#eae7e7',
        'surface-container-highest': '#e4e2e1',
        'surface-variant': '#e4e2e1',
        'surface-tint': '#5e5f5a',
        'inverse-surface': '#303030',
        'inverse-on-surface': '#f3f0ef',

        primary: '#5e5f5a',
        'on-primary': '#ffffff',
        'primary-container': '#fdfcf5',
        'on-primary-container': '#74746f',
        'primary-fixed': '#e3e3dc',
        'primary-fixed-dim': '#c7c7c0',
        'on-primary-fixed': '#1b1c18',
        'on-primary-fixed-variant': '#464742',
        'inverse-primary': '#c7c7c0',

        secondary: '#735c00',
        'on-secondary': '#ffffff',
        'secondary-container': '#fed65b',
        'on-secondary-container': '#745c00',
        'secondary-fixed': '#ffe088',
        'secondary-fixed-dim': '#e9c349',
        'on-secondary-fixed': '#241a00',
        'on-secondary-fixed-variant': '#574500',

        tertiary: '#98453c',
        'on-tertiary': '#ffffff',
        'tertiary-container': '#fffbfa',
        'on-tertiary-container': '#b3594f',
        'tertiary-fixed': '#ffdad5',
        'tertiary-fixed-dim': '#ffb4aa',
        'on-tertiary-fixed': '#3f0303',
        'on-tertiary-fixed-variant': '#7a2e27',

        outline: '#767871',
        'outline-variant': '#c7c7bf',

        'on-background': '#1b1c1c',
        'on-surface': '#1b1c1c',
        'on-surface-variant': '#464742',

        error: '#ba1a1a',
        'on-error': '#ffffff',
        'error-container': '#ffdad6',
        'on-error-container': '#93000a',

        success: '#2e7d32',
        warning: '#b26a00',
        info: '#0b6bcb',
      },
      borderRadius: {
        DEFAULT: '0.25rem',
        lg: '0.5rem',
        xl: '0.75rem',
        full: '9999px',
      },
      spacing: {
        'margin-desktop': '80px',
        'margin-mobile': '20px',
        'section-gap': '120px',
        gutter: '24px',
        'stack-sm': '8px',
        'stack-md': '16px',
        'stack-lg': '32px',
        unit: '4px',
      },
      fontFamily: {
        // CSS variables are set by next/font/google in apps/web (layout.tsx).
        // The string fallbacks ('Manrope', '"Noto Serif"') are used by apps/admin
        // which loads the same fonts via <link> in index.html.
        serif: ['var(--font-noto-serif)', '"Noto Serif"', 'serif'],
        sans: ['var(--font-manrope)', 'Manrope', 'system-ui', 'sans-serif'],
        'display-xl': ['var(--font-noto-serif)', '"Noto Serif"', 'serif'],
        'headline-lg': ['var(--font-noto-serif)', '"Noto Serif"', 'serif'],
        'headline-md': ['var(--font-noto-serif)', '"Noto Serif"', 'serif'],
        'body-lg': ['var(--font-manrope)', 'Manrope', 'sans-serif'],
        'body-md': ['var(--font-manrope)', 'Manrope', 'sans-serif'],
        'label-caps': ['var(--font-manrope)', 'Manrope', 'sans-serif'],
      },
      fontSize: {
        'display-xl': [
          '64px',
          { lineHeight: '1.1', letterSpacing: '-0.02em', fontWeight: '400' },
        ],
        'headline-lg': [
          '48px',
          { lineHeight: '1.2', letterSpacing: '-0.01em', fontWeight: '400' },
        ],
        'headline-md': ['32px', { lineHeight: '1.3', fontWeight: '400' }],
        'body-lg': ['18px', { lineHeight: '1.6', fontWeight: '400' }],
        'body-md': ['16px', { lineHeight: '1.6', fontWeight: '400' }],
        'label-caps': [
          '12px',
          { lineHeight: '1.0', letterSpacing: '0.15em', fontWeight: '600' },
        ],
      },
    },
  },
  plugins: [],
};
