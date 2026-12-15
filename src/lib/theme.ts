// Aparência: modo claro/escuro e cor de destaque. Vale para o aparelho.

export type ThemeMode = 'system' | 'light' | 'dark'

export const ACCENTS: { name: string; value: string }[] = [
  { name: 'Azul', value: '#0a84ff' },
  { name: 'Índigo', value: '#5e5ce6' },
  { name: 'Roxo', value: '#bf5af2' },
  { name: 'Rosa', value: '#ff375f' },
  { name: 'Laranja', value: '#ff7a1a' },
  { name: 'Verde', value: '#30b158' },
  { name: 'Azul-petróleo', value: '#30a0b4' },
  { name: 'Grafite', value: '#8e8e93' },
]

export interface Theme {
  mode: ThemeMode
  accent: string
}

const KEY = 'aparencia'
const DEFAULT: Theme = { mode: 'system', accent: ACCENTS[0].value }

export function loadTheme(): Theme {
  try {
    return { ...DEFAULT, ...(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Theme>) }
  } catch {
    return DEFAULT
  }
}

const dark = (mode: ThemeMode) =>
  mode === 'dark' || (mode === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches)

export function applyTheme(t: Theme) {
  const root = document.documentElement
  const isDark = dark(t.mode)
  root.dataset.theme = isDark ? 'dark' : 'light'
  root.style.setProperty('--accent', t.accent)
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', isDark ? '#000000' : '#ffffff')
}

export function saveTheme(t: Theme) {
  localStorage.setItem(KEY, JSON.stringify(t))
  applyTheme(t)
  window.dispatchEvent(new Event('themechange'))
}

/** Aplica ao abrir e acompanha a troca claro/escuro do sistema. */
export function initTheme() {
  applyTheme(loadTheme())
  window
    .matchMedia('(prefers-color-scheme: dark)')
    .addEventListener('change', () => applyTheme(loadTheme()))
}
