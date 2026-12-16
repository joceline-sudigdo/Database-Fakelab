import type { Config } from 'tailwindcss'
import animate from 'tailwindcss-animate'

const c = (v: string) => `hsl(var(--${v}) / <alpha-value>)`

const config: Config = {
  darkMode: ['class'], // tidak dipakai: hanya tema terang
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    container: { center: true, padding: '1.25rem', screens: { '2xl': '1400px' } },
    // Gaya workshop: semua sudut tajam, kecuali yang memang bulat (rounded-full).
    borderRadius: { none: '0', sm: '0', DEFAULT: '0', md: '0', lg: '0', xl: '0', '2xl': '0', full: '9999px', card: '0.75rem', field: '0.375rem' },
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
        brand: c('brand'),
        info: c('info'),
      },
      fontFamily: {
        display: ['var(--font-display)', 'Arial Narrow', 'sans-serif'],
        heading: ['var(--font-display)', 'Arial Narrow', 'sans-serif'],
        gothic: ['var(--font-gothic)', 'serif'],
        poster: ['var(--font-poster)', 'Impact', 'sans-serif'],
        code: ['var(--font-code)', 'ui-monospace', 'monospace'],
        body: ['var(--font-sans)', 'system-ui', 'sans-serif'],
        sans: ['var(--font-sans)', 'system-ui', 'sans-serif'],
        // Label kecil memakai grotesk yang sama (gaya toko streetwear), bukan monospace.
        mono: ['var(--font-sans)', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        // Gaya baru datar: bayangan lama dinetralkan, hanya "offset" untuk stempel ala logo.
        hard: '0 0 #0000',
        'hard-red': '0 0 #0000',
        'hard-sm': '0 0 #0000',
        offset: '3px 3px 0 0 hsl(var(--foreground))',
      },
    },
  },
  plugins: [animate],
}
export default config
