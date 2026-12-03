import type { Config } from 'tailwindcss'
import animate from 'tailwindcss-animate'

const c = (v: string) => `hsl(var(--${v}) / <alpha-value>)`

const config: Config = {
  darkMode: ['class'],
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    container: { center: true, padding: '1.25rem', screens: { '2xl': '1400px' } },
    // Gaya workshop: semua sudut tajam, kecuali yang memang bulat (rounded-full).
    borderRadius: { none: '0', sm: '0', DEFAULT: '0', md: '0', lg: '0', xl: '0', '2xl': '0', full: '9999px' },
    extend: {
      colors: {
        border: c('border'), input: c('input'), ring: c('ring'),
        background: c('background'), foreground: c('foreground'),
        primary: { DEFAULT: c('primary'), foreground: c('primary-foreground') },
        secondary: { DEFAULT: c('secondary'), foreground: c('secondary-foreground') },
        destructive: { DEFAULT: c('destructive'), foreground: c('destructive-foreground') },
        muted: { DEFAULT: c('muted'), foreground: c('muted-foreground') },
        accent: { DEFAULT: c('accent'), foreground: c('accent-foreground') },
        popover: { DEFAULT: c('popover'), foreground: c('popover-foreground') },
        card: { DEFAULT: c('card'), foreground: c('card-foreground') },
        success: c('success'),
        warning: c('warning'),
      },
      fontFamily: {
        display: ['var(--font-display)', 'Impact', 'sans-serif'],
        heading: ['var(--font-display)', 'Impact', 'sans-serif'],
        body: ['var(--font-sans)', 'system-ui', 'sans-serif'],
        sans: ['var(--font-sans)', 'system-ui', 'sans-serif'],
        mono: ['var(--font-mono)', 'ui-monospace', 'monospace'],
      },
      boxShadow: {
        hard: '4px 4px 0 0 hsl(var(--hard-shadow))',
        'hard-red': '4px 4px 0 0 hsl(var(--primary))',
        'hard-sm': '2px 2px 0 0 hsl(var(--hard-shadow))',
      },
    },
  },
  plugins: [animate],
}
export default config
