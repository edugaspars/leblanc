import { useEffect, useState } from 'react'
import { loadTheme, type Theme } from './theme'

/** Aparência atual; atualiza quando o usuário muda nas configurações. */
export function useTheme(): Theme {
  const [theme, setTheme] = useState(loadTheme)
  useEffect(() => {
    const on = () => setTheme(loadTheme())
    window.addEventListener('themechange', on)
    return () => window.removeEventListener('themechange', on)
  }, [])
  return theme
}
