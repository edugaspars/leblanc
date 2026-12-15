import { useEffect } from 'react'
import { loadFundo } from '../lib/fundo'
import { startGlass } from '../lib/glassgl'
import { startLiquid } from '../lib/liquid'
import { loadTheme } from '../lib/theme'

/** Refração real por SVG: desligada enquanto o vidro é refeito. */
const LIQUID = false

/**
 * Fundo de bolhas + refração ao vivo (WebGL). Fica atrás de tudo; os elementos `.gl-el`
 * (classe do componente Glass) ficam transparentes e mostram a cena refratada.
 * Sem WebGL ou com o fundo desligado, o vidro cai para o desfoque em CSS.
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
    const stopLiquid = LIQUID ? startLiquid() : () => {}
    window.addEventListener('fundochange', sync)
    return () => {
      window.removeEventListener('fundochange', sync)
      stopLiquid()
      off()
    }
  }, [])
  return null
}
