// Vidro líquido real: cada elemento `.gl-el` ganha um filtro SVG (mapa de deslocamento) aplicado
// ao que está atrás dele, então a borda curva entorta de verdade os textos e cartões que passam por baixo.
// Só em navegadores baseados no Chrome (Chrome, Edge, Brave); nos outros fica o desfoque do CSS.

const NS = 'http://www.w3.org/2000/svg'
const SCALE = 64 // força do deslocamento, em px
const done = new Set<string>()

const supported = () =>
  /Chrome\//.test(navigator.userAgent) && typeof CSS !== 'undefined' && CSS.supports('backdrop-filter', 'url(#x)')

/** Mapa: em cada ponto da faixa da borda, o vetor (R, G) aponta para dentro; 128 = sem desvio. */
function displacementMap(w: number, h: number, r: number, bevel: number): string | null {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const x = c.getContext('2d')
  if (!x) return null
  const im = x.createImageData(w, h)
  const d = im.data
  const hw = w / 2
  const hh = h / 2
  const ix = hw - r
  const iy = hh - r
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const px = i + 0.5 - hw
      const py = j + 0.5 - hh
      const qx = Math.abs(px) - ix
      const qy = Math.abs(py) - iy
      const ox = Math.max(qx, 0)
      const oy = Math.max(qy, 0)
      const len = Math.sqrt(ox * ox + oy * oy)
      const inside = r - (len + Math.min(Math.max(qx, qy), 0))
      const k = (j * w + i) * 4
      let vx = 0
      let vy = 0
      if (inside >= 0 && inside < bevel) {
        const m = Math.pow(1 - inside / bevel, 2)
        let nx: number
        let ny: number
        if (len > 0) {
          nx = (ox / len) * (px < 0 ? -1 : 1)
          ny = (oy / len) * (py < 0 ? -1 : 1)
        } else if (qx > qy) {
          nx = px < 0 ? -1 : 1
          ny = 0
        } else {
          nx = 0
          ny = py < 0 ? -1 : 1
        }
        vx = -nx * m
        vy = -ny * m
      }
      d[k] = 128 + 127 * vx
      d[k + 1] = 128 + 127 * vy
      d[k + 2] = 128
      d[k + 3] = 255
    }
  }
  x.putImageData(im, 0, 0)
  return c.toDataURL('image/png')
}

/** Liga o vidro real. Devolve a função de desligar. */
export function startLiquid(): () => void {
  if (!supported()) return () => {}
  const svg = document.createElementNS(NS, 'svg')
  svg.setAttribute('width', '0')
  svg.setAttribute('height', '0')
  svg.setAttribute('aria-hidden', 'true')
  svg.style.cssText = 'position:absolute;pointer-events:none'
  const defs = document.createElementNS(NS, 'defs')
  svg.appendChild(defs)
  document.body.appendChild(svg)

  const apply = (el: HTMLElement) => {
    const w = el.offsetWidth
    const h = el.offsetHeight
    if (w < 12 || h < 12) return
    const r = Math.min(parseFloat(getComputedStyle(el).borderTopLeftRadius) || 20, w / 2, h / 2)
    const bevel = Math.min(30, r + 4, w / 2, h / 2)
    const id = `lq${w}x${h}r${Math.round(r)}`
    if (!done.has(id)) {
      const url = displacementMap(w, h, r, bevel)
      if (!url) return
      const f = document.createElementNS(NS, 'filter')
      f.setAttribute('id', id)
      f.setAttribute('filterUnits', 'userSpaceOnUse')
      f.setAttribute('primitiveUnits', 'userSpaceOnUse')
      f.setAttribute('x', '0')
      f.setAttribute('y', '0')
      f.setAttribute('width', String(w))
      f.setAttribute('height', String(h))
      f.setAttribute('color-interpolation-filters', 'sRGB')
      const im = document.createElementNS(NS, 'feImage')
      im.setAttribute('href', url)
      im.setAttribute('x', '0')
      im.setAttribute('y', '0')
      im.setAttribute('width', String(w))
      im.setAttribute('height', String(h))
      im.setAttribute('preserveAspectRatio', 'none')
      im.setAttribute('result', 'map')
      const dm = document.createElementNS(NS, 'feDisplacementMap')
      dm.setAttribute('in', 'SourceGraphic')
      dm.setAttribute('in2', 'map')
      dm.setAttribute('scale', String(SCALE))
      dm.setAttribute('xChannelSelector', 'R')
      dm.setAttribute('yChannelSelector', 'G')
      f.appendChild(im)
      f.appendChild(dm)
      defs.appendChild(f)
      done.add(id)
    }
    const v = `url(#${id}) blur(1.5px) saturate(1.6) brightness(1.1)`
    el.style.backdropFilter = v
    el.style.setProperty('-webkit-backdrop-filter', v)
  }

  const ro = new ResizeObserver((entries) => {
    for (const e of entries) apply(e.target as HTMLElement)
  })
  const seen = new WeakSet<Element>()
  let queued = false
  const scan = () => {
    queued = false
    document.querySelectorAll<HTMLElement>('.gl-el').forEach((el) => {
      if (seen.has(el)) return
      seen.add(el)
      ro.observe(el)
      apply(el)
    })
  }
  const mo = new MutationObserver(() => {
    if (!queued) {
      queued = true
      requestAnimationFrame(scan)
    }
  })
  mo.observe(document.body, { childList: true, subtree: true })
  scan()
  return () => {
    mo.disconnect()
    ro.disconnect()
    svg.remove()
    done.clear()
  }
}
