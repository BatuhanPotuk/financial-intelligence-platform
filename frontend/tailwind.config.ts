import type { Config } from 'tailwindcss';

const withOpacity = (rgbVar: string): string => `rgb(var(${rgbVar}) / <alpha-value>)`;

const config: Config = {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // Semantic tokens (support Tailwind /15, /30, /40, /80 alpha modifiers)
        canvas: withOpacity('--bg-canvas-rgb'),
        surface: withOpacity('--bg-surface-rgb'),
        elevated: withOpacity('--bg-elevated-rgb'),
        border: {
          DEFAULT: withOpacity('--border-subtle-rgb'),
          subtle: withOpacity('--border-subtle-rgb'),
          strong: withOpacity('--border-strong-rgb'),
        },
        accent: {
          DEFAULT: withOpacity('--accent-primary-rgb'),
          primary: withOpacity('--accent-primary-rgb'),
          secondary: withOpacity('--accent-secondary-rgb'),
          text: withOpacity('--accent-text-rgb'),
          foreground: withOpacity('--accent-foreground-rgb'),
        },
        text: {
          primary: withOpacity('--text-primary-rgb'),
          secondary: withOpacity('--text-secondary-rgb'),
        },
        status: {
          success: withOpacity('--status-success-rgb'),
          'success-fg': withOpacity('--status-success-fg-rgb'),
          warning: withOpacity('--status-warning-rgb'),
          'warning-fg': withOpacity('--status-warning-fg-rgb'),
          danger: withOpacity('--status-danger-rgb'),
          'danger-fg': withOpacity('--status-danger-fg-rgb'),
        },
        ring: withOpacity('--focus-ring-rgb'),

        // Component tokens
        card: {
          DEFAULT: withOpacity('--card-bg-rgb'),
          border: withOpacity('--card-border-rgb'),
        },
        input: {
          DEFAULT: withOpacity('--input-bg-rgb'),
          border: withOpacity('--input-border-rgb'),
        },
        sidebar: {
          DEFAULT: withOpacity('--sidebar-bg-rgb'),
          border: withOpacity('--sidebar-border-rgb'),
        },
        navbar: {
          DEFAULT: withOpacity('--navbar-bg-rgb'),
          border: withOpacity('--navbar-border-rgb'),
        },
        'nav-pill': {
          bg: withOpacity('--nav-pill-active-bg-rgb'),
          fg: withOpacity('--nav-pill-active-fg-rgb'),
        },
        tooltip: {
          DEFAULT: withOpacity('--tooltip-bg-rgb'),
          border: withOpacity('--tooltip-border-rgb'),
        },
      },
      fontFamily: {
        sans: [
          'Inter',
          'Plus Jakarta Sans',
          '-apple-system',
          'BlinkMacSystemFont',
          '"Segoe UI"',
          'Roboto',
          'sans-serif',
        ],
        display: [
          'Plus Jakarta Sans',
          'Inter',
          '-apple-system',
          'BlinkMacSystemFont',
          '"Segoe UI"',
          'Roboto',
          'sans-serif',
        ],
        mono: [
          'ui-monospace',
          'SFMono-Regular',
          'Menlo',
          'Monaco',
          'Consolas',
          '"Liberation Mono"',
          '"Courier New"',
          'monospace',
        ],
      },
      spacing: {
        sidebar: 'var(--sidebar-width)',
        navbar: 'var(--navbar-height)',
      },
      borderRadius: {
        card: 'var(--card-radius)',
        button: 'var(--button-radius)',
        badge: 'var(--badge-radius)',
      },
      transitionTimingFunction: {
        'out-ui': 'var(--ease-out)',
        'in-out-ui': 'var(--ease-in-out)',
        drawer: 'var(--ease-drawer)',
      },
      transitionDuration: {
        press: 'var(--duration-press)',
        fast: 'var(--duration-fast)',
        normal: 'var(--duration-normal)',
        drawer: 'var(--duration-drawer)',
      },
    },
  },
  plugins: [],
};

export default config;
