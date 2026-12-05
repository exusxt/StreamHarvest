/**
 * Renderer-side UI utilities: the theme registry (including the Gallery Glass
 * family that is the default), background handling and formatting helpers.
 * Ported from the Summer Breeze GUI design system.
 */

/** CSS custom properties (--sc64-*) a theme defines; applied via applyTheme. */
export type ThemeVars = Record<string, string>

/** The selectable theme ids, grouped: Gallery Glass family first, then solid. */
export type ThemeId =
  | 'gallery'
  | 'galleryblack'
  | 'gallerygreen'
  | 'galleryblue'
  | 'galleryred'
  | 'galleryorange'
  | 'gallerypurple'
  | 'midnight'
  | 'ocean'
  | 'forest'
  | 'sunset'
  | 'royal'
  | 'candy'
  | 'paper'

export const THEME_IDS: ThemeId[] = [
  'gallery',
  'galleryblack',
  'gallerygreen',
  'galleryblue',
  'galleryred',
  'galleryorange',
  'gallerypurple',
  'midnight',
  'ocean',
  'forest',
  'sunset',
  'royal',
  'candy',
  'paper'
]

export const THEME_NAMES: Record<ThemeId, string> = {
  gallery: 'Gallery Glass',
  galleryblack: 'Gallery Black Glass',
  gallerygreen: 'Gallery Green Glass',
  galleryblue: 'Gallery Blue Glass',
  galleryred: 'Gallery Red Glass',
  galleryorange: 'Gallery Orange Glass',
  gallerypurple: 'Gallery Purple Glass',
  midnight: 'Midnight',
  ocean: 'Ocean',
  forest: 'Forest',
  sunset: 'Sunset',
  royal: 'Royal',
  candy: 'Candy',
  paper: 'Paper'
}

/** Formats a byte count into a human-readable unit string (B..PB). */
export function formatBytes(bytes: number | null | undefined, decimals = 1, locale?: string): string {
  if (bytes === null || bytes === undefined || !Number.isFinite(bytes) || bytes <= 0) return '—'
  const units = ['B', 'KB', 'MB', 'GB', 'TB', 'PB']
  let value = bytes
  let i = 0
  while (value >= 1024 && i < units.length - 1) {
    value /= 1024
    i++
  }
  const formatted = new Intl.NumberFormat(locale, {
    minimumFractionDigits: i === 0 ? 0 : decimals,
    maximumFractionDigits: i === 0 ? 0 : decimals
  }).format(value)
  return `${formatted} ${units[i]}`
}

/** Formats a duration (seconds) as h:mm:ss / mm:ss. */
export function formatDuration(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds) || seconds <= 0) return '—'
  const s = Math.round(seconds)
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = s % 60
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`
  return `${m}:${String(sec).padStart(2, '0')}`
}

type GalleryVariant = {
  panel: string
  panel2: string
  deep: string
  border: string
  borderlight: string
  accent: string
  accent2: string
  good: string
  warn: string
  bad: string
  muted: string
  text: string
  glow: string
  overlay: string
}

/**
 * Builds the full CSS variable set for a Gallery (photo-background) variant:
 * panels stay translucent so the background image shows through.
 */
function glassVars(v: GalleryVariant): ThemeVars {
  return {
    '--sc64-bg': '#0b1020',
    '--sc64-panel': v.panel,
    '--sc64-panel2': v.panel2,
    '--sc64-deep': v.deep,
    '--sc64-border': v.border,
    '--sc64-borderlight': v.borderlight,
    '--sc64-accent': v.accent,
    '--sc64-accent2': v.accent2,
    '--sc64-good': v.good,
    '--sc64-warn': v.warn,
    '--sc64-bad': v.bad,
    '--sc64-muted': v.muted,
    '--sc64-text': v.text,
    '--sc64-glow': v.glow,
    '--sc64-gallery-overlay': v.overlay
  }
}

// Color variants for the Gallery Glass family, listed first in THEMES because
// "gallery" is the default theme on fresh installs.
const GALLERY_VARIANTS: Record<string, GalleryVariant> = {
  gallery: {
    panel: 'rgba(17, 26, 48, 0.68)',
    panel2: 'rgba(14, 21, 38, 0.60)',
    deep: '#070b16',
    border: '#223052',
    borderlight: '#2e3f6b',
    accent: '#38bdf8',
    accent2: '#a78bfa',
    good: '#34d399',
    warn: '#fbbf24',
    bad: '#f87171',
    muted: '#8b98b8',
    text: '#e2e8f0',
    glow: '0 0 24px rgba(56, 189, 248, 0.25)',
    overlay: 'rgba(7, 11, 22, 0.55)'
  },
  galleryblack: {
    panel: 'rgba(8, 10, 17, 0.74)',
    panel2: 'rgba(5, 7, 12, 0.66)',
    deep: '#05070d',
    border: '#1b2338',
    borderlight: '#2b3a55',
    accent: '#cbd5e1',
    accent2: '#94a3b8',
    good: '#34d399',
    warn: '#fbbf24',
    bad: '#f87171',
    muted: '#8b98b8',
    text: '#e2e8f0',
    glow: '0 0 24px rgba(203, 213, 225, 0.22)',
    overlay: 'rgba(0, 0, 0, 0.62)'
  },
  gallerygreen: {
    panel: 'rgba(12, 30, 22, 0.68)',
    panel2: 'rgba(9, 24, 17, 0.60)',
    deep: '#04120c',
    border: '#1e3b2f',
    borderlight: '#2c5847',
    accent: '#34d399',
    accent2: '#a3e635',
    good: '#6ee7b7',
    warn: '#fbbf24',
    bad: '#f87171',
    muted: '#87a89a',
    text: '#e7f5ee',
    glow: '0 0 24px rgba(52, 211, 153, 0.25)',
    overlay: 'rgba(5, 18, 11, 0.50)'
  },
  galleryblue: {
    panel: 'rgba(13, 24, 46, 0.68)',
    panel2: 'rgba(10, 19, 37, 0.60)',
    deep: '#04070d',
    border: '#1e3452',
    borderlight: '#2b4c7a',
    accent: '#60a5fa',
    accent2: '#22d3ee',
    good: '#34d399',
    warn: '#fbbf24',
    bad: '#fb7185',
    muted: '#8aa4c8',
    text: '#e0f2fe',
    glow: '0 0 24px rgba(96, 165, 250, 0.25)',
    overlay: 'rgba(5, 10, 24, 0.50)'
  },
  galleryred: {
    panel: 'rgba(38, 16, 20, 0.68)',
    panel2: 'rgba(30, 12, 15, 0.60)',
    deep: '#170506',
    border: '#47222a',
    borderlight: '#66313b',
    accent: '#fb7185',
    accent2: '#fbbf24',
    good: '#34d399',
    warn: '#facc15',
    bad: '#fb7185',
    muted: '#d39aa3',
    text: '#fde8ea',
    glow: '0 0 24px rgba(251, 113, 133, 0.25)',
    overlay: 'rgba(24, 5, 8, 0.50)'
  },
  galleryorange: {
    panel: 'rgba(40, 24, 12, 0.68)',
    panel2: 'rgba(32, 18, 9, 0.60)',
    deep: '#180b03',
    border: '#4a3017',
    borderlight: '#6b4520',
    accent: '#fb923c',
    accent2: '#fbbf24',
    good: '#34d399',
    warn: '#fbbf24',
    bad: '#f87171',
    muted: '#d3ad92',
    text: '#fdf0e3',
    glow: '0 0 24px rgba(251, 146, 60, 0.25)',
    overlay: 'rgba(26, 11, 3, 0.50)'
  },
  gallerypurple: {
    panel: 'rgba(30, 18, 48, 0.68)',
    panel2: 'rgba(24, 14, 38, 0.60)',
    deep: '#0f0718',
    border: '#3a2a55',
    borderlight: '#553d78',
    accent: '#a78bfa',
    accent2: '#f472b6',
    good: '#34d399',
    warn: '#fbbf24',
    bad: '#f87171',
    muted: '#b5a6d8',
    text: '#f3ecfc',
    glow: '0 0 24px rgba(167, 139, 250, 0.25)',
    overlay: 'rgba(14, 5, 24, 0.50)'
  }
}

/** True for the Gallery Glass family (ids starting with "gallery"). */
export function isGalleryTheme(id: ThemeId): boolean {
  return id.startsWith('gallery')
}

// All selectable themes. The Gallery Glass family is grouped first and is the
// default on fresh installs.
export const THEMES: Record<ThemeId, { name: string; vars: ThemeVars }> = {
  midnight: {
    name: 'Midnight',
    vars: {
      '--sc64-bg': '#0b1020',
      '--sc64-panel': '#111a30',
      '--sc64-panel2': '#0e1526',
      '--sc64-deep': '#070b16',
      '--sc64-border': '#223052',
      '--sc64-borderlight': '#2e3f6b',
      '--sc64-accent': '#38bdf8',
      '--sc64-accent2': '#a78bfa',
      '--sc64-good': '#34d399',
      '--sc64-warn': '#fbbf24',
      '--sc64-bad': '#f87171',
      '--sc64-muted': '#8b98b8',
      '--sc64-text': '#e2e8f0',
      '--sc64-glow': '0 0 24px rgba(56, 189, 248, 0.25)'
    }
  },
  ocean: {
    name: 'Ocean',
    vars: {
      '--sc64-bg': '#04141f',
      '--sc64-panel': '#082b3d',
      '--sc64-panel2': '#06212f',
      '--sc64-deep': '#020d14',
      '--sc64-border': '#0e3d56',
      '--sc64-borderlight': '#17567a',
      '--sc64-accent': '#22d3ee',
      '--sc64-accent2': '#60a5fa',
      '--sc64-good': '#34d399',
      '--sc64-warn': '#facc15',
      '--sc64-bad': '#fb7185',
      '--sc64-muted': '#7aa2bb',
      '--sc64-text': '#e0f2fe',
      '--sc64-glow': '0 0 24px rgba(34, 211, 238, 0.25)'
    }
  },
  forest: {
    name: 'Forest',
    vars: {
      '--sc64-bg': '#0c1512',
      '--sc64-panel': '#14241d',
      '--sc64-panel2': '#0f1d17',
      '--sc64-deep': '#070d0a',
      '--sc64-border': '#1e3b2f',
      '--sc64-borderlight': '#2c5847',
      '--sc64-accent': '#34d399',
      '--sc64-accent2': '#a3e635',
      '--sc64-good': '#4ade80',
      '--sc64-warn': '#fbbf24',
      '--sc64-bad': '#f87171',
      '--sc64-muted': '#87a89a',
      '--sc64-text': '#e7f5ee',
      '--sc64-glow': '0 0 24px rgba(52, 211, 153, 0.25)'
    }
  },
  sunset: {
    name: 'Sunset',
    vars: {
      '--sc64-bg': '#1d0f1e',
      '--sc64-panel': '#2d1530',
      '--sc64-panel2': '#251226',
      '--sc64-deep': '#150a16',
      '--sc64-border': '#47224a',
      '--sc64-borderlight': '#653466',
      '--sc64-accent': '#fb7185',
      '--sc64-accent2': '#fbbf24',
      '--sc64-good': '#4ade80',
      '--sc64-warn': '#fbbf24',
      '--sc64-bad': '#fb7185',
      '--sc64-muted': '#b58ab5',
      '--sc64-text': '#fce7f3',
      '--sc64-glow': '0 0 24px rgba(251, 113, 133, 0.25)'
    }
  },
  gallery: { name: 'Gallery Glass', vars: glassVars(GALLERY_VARIANTS.gallery) },
  galleryblack: { name: 'Gallery Black Glass', vars: glassVars(GALLERY_VARIANTS.galleryblack) },
  gallerygreen: { name: 'Gallery Green Glass', vars: glassVars(GALLERY_VARIANTS.gallerygreen) },
  galleryblue: { name: 'Gallery Blue Glass', vars: glassVars(GALLERY_VARIANTS.galleryblue) },
  galleryred: { name: 'Gallery Red Glass', vars: glassVars(GALLERY_VARIANTS.galleryred) },
  galleryorange: { name: 'Gallery Orange Glass', vars: glassVars(GALLERY_VARIANTS.galleryorange) },
  gallerypurple: { name: 'Gallery Purple Glass', vars: glassVars(GALLERY_VARIANTS.gallerypurple) },
  royal: {
    name: 'Royal',
    vars: {
      '--sc64-bg': '#0d0b21',
      '--sc64-panel': '#171436',
      '--sc64-panel2': '#13102c',
      '--sc64-deep': '#08071a',
      '--sc64-border': '#2a2652',
      '--sc64-borderlight': '#3d3780',
      '--sc64-accent': '#818cf8',
      '--sc64-accent2': '#c084fc',
      '--sc64-good': '#34d399',
      '--sc64-warn': '#fbbf24',
      '--sc64-bad': '#f87171',
      '--sc64-muted': '#9aa3d8',
      '--sc64-text': '#e6e7f5',
      '--sc64-glow': '0 0 24px rgba(129, 140, 248, 0.25)'
    }
  },
  candy: {
    name: 'Candy',
    vars: {
      '--sc64-bg': '#1a0b2e',
      '--sc64-panel': '#261040',
      '--sc64-panel2': '#1f0c36',
      '--sc64-deep': '#120623',
      '--sc64-border': '#3d1d63',
      '--sc64-borderlight': '#5b2f8f',
      '--sc64-accent': '#f472b6',
      '--sc64-accent2': '#22d3ee',
      '--sc64-good': '#4ade80',
      '--sc64-warn': '#fbbf24',
      '--sc64-bad': '#fb7185',
      '--sc64-muted': '#c39bd8',
      '--sc64-text': '#fae8ff',
      '--sc64-glow': '0 0 24px rgba(244, 114, 182, 0.28)'
    }
  },
  paper: {
    name: 'Paper',
    vars: {
      '--sc64-bg': '#f1f5f9',
      '--sc64-panel': '#ffffff',
      '--sc64-panel2': '#e2e8f0',
      '--sc64-deep': '#cbd5e1',
      '--sc64-border': '#cbd5e1',
      '--sc64-borderlight': '#94a3b8',
      '--sc64-accent': '#2563eb',
      '--sc64-accent2': '#7c3aed',
      '--sc64-good': '#16a34a',
      '--sc64-warn': '#d97706',
      '--sc64-bad': '#dc2626',
      '--sc64-muted': '#64748b',
      '--sc64-text': '#1e293b',
      '--sc64-glow': '0 0 24px rgba(37, 99, 235, 0.18)'
    }
  }
}

/**
 * Applies a theme by writing its CSS variables onto <html> and recording the
 * active id in the dataset. Falls back to the default Gallery Glass theme.
 */
export function applyTheme(id: ThemeId): void {
  const theme = THEMES[id] ?? THEMES.gallery
  for (const [key, value] of Object.entries(theme.vars)) {
    document.documentElement.style.setProperty(key, value)
  }
  document.documentElement.dataset.theme = id
}

/** Joins non-empty class names with spaces (a tiny classnames helper). */
export function cn(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ')
}
