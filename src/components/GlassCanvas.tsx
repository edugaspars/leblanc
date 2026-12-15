import { useEffect } from 'react'
import { loadFundo } from '../lib/fundo'
import { startGlass } from '../lib/glassgl'
import { loadTheme } from '../lib/theme'

/**
 * Fundo de bolhas animado (WebGL), atrás de tudo. O vidro (componente Glass + liquid.ts)
 * refrata esse fundo e o conteúdo que passa por baixo; funciona também com o fundo desligado.
 */
export function GlassCanvas() {
  useEffect(() => {
    let stop: (() => void) | null = null
    let canvas: HTMLCanvasElement | null = null

    const state = () => {
      const t = loadTheme()
      const f = loadFundo()
      return {
        dark: document.documentElement.dataset.theme === 'dark',
        color: f.color || t.accent,
      }
    }
    const off = () => {
      stop?.()
      stop = null
      canvas?.remove()
      canvas = null
      document.body.classList.remove('gl')
    }
    const sync = () => {
      if (!loadFundo().on) return off()
      if (stop) return
      canvas = document.createElement('canvas')
      canvas.id = 'glc'
      canvas.setAttribute('aria-hidden', 'true')
      document.body.prepend(canvas)
      stop = startGlass(canvas, state)
      if (stop) document.body.classList.add('gl')
      else off()
    }
    sync()
    window.addEventListener('fundochange', sync)
    return () => {
      window.removeEventListener('fundochange', sync)
      off()
    }
  }, [])
  return null
}
