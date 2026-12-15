// Vidro líquido (estilo iOS 26). Cada elemento de vidro ganha um filtro SVG aplicado ao que está
// atrás dele (backdrop-filter: url(#…)): uma lente convexa que entorta de verdade o fundo de bolhas e os
// textos e cartões que passam por baixo. A refração é feita três vezes, com força um pouco diferente
// em cada canal de cor (vermelho mais, azul menos), e os canais são somados de volta. Onde o desvio é
// forte (a borda curva) as cores se separam e aparece o arco-íris da dispersão, como num prisma.
//
// Custo: nenhum laço de animação. O mapa da lente é gerado uma vez por tamanho de elemento (cache)
// e o navegador aplica o filtro na GPU só quando o que está atrás muda.
// Só em navegadores baseados no Chrome (Chrome, Edge, Brave, Opera). Nos outros fica o vidro do CSS.

const NS = 'http://www.w3.org/2000/svg'

/** Separação de cor: o vermelho desvia (1 + CA) vezes, o azul (1 − CA) vezes. */
const CA = 0.08
/** Ampliação leve do miolo (lupa): 0,03 ≈ 3 % maior. */
const ZOOM = 0.03

let ok: boolean | null = null
let defs: SVGDefsElement | null = null
const made = new Set<string>()

export function liquidSupported(): boolean {
  if (ok === null) {
    ok =
      typeof window !== 'undefined' &&
      /Chrome\//.test(navigator.userAgent) &&
      typeof CSS !== 'undefined' &&
      CSS.supports('backdrop-filter', 'url(#x)')
    if (ok) document.documentElement.dataset.lq = ''
  }
  return ok
}

function ensureDefs(): SVGDefsElement {
  if (defs?.isConnected) return defs
  const svg = document.createElementNS(NS, 'svg')
  svg.setAttribute('width', '0')
  svg.setAttribute('height', '0')
  svg.setAttribute('aria-hidden', 'true')
  svg.style.cssText = 'position:absolute;width:0;height:0;pointer-events:none'
  defs = document.createElementNS(NS, 'defs')
  svg.appendChild(defs)
  document.body.appendChild(svg)
  return defs
}

/**
 * Mapa da lente. Em cada ponto, (R, G) dizem de onde buscar o fundo: 128 = sem desvio.
 * A borda (faixa `bevel`) puxa o fundo para dentro com força que cai suavemente até o miolo,
 * como a beirada arredondada de uma gota; o miolo é levemente ampliado.
 * Devolve a imagem e o desvio máximo em px (vira o `scale` do feDisplacementMap).
 */
function lensMap(w: number, h: number, r: number): { url: string; max: number } | null {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const x = c.getContext('2d')
  if (!x) return null
  const short = Math.min(w, h)
  // faixa da beirada estreita e miolo plano (nítido); na beirada o fundo é puxado para dentro e esticado
  const bevel = Math.max(8, Math.min(Math.min(r, short / 2) * 0.62, 18))
  const edge = bevel * 0.45 // desvio na beirada, em px
  const hw = w / 2
  const hh = h / 2
  const ix = hw - r
  const iy = hh - r
  const zx = hw * ZOOM
  const zy = hh * ZOOM
  const max = Math.ceil(edge + Math.max(zx, zy) + 1)
  const im = x.createImageData(w, h)
  const d = im.data
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const px = i + 0.5 - hw
      const py = j + 0.5 - hh
      const qx = Math.abs(px) - ix
      const qy = Math.abs(py) - iy
      const ox = Math.max(qx, 0)
      const oy = Math.max(qy, 0)
      const len = Math.sqrt(ox * ox + oy * oy)
      const inside = r - (len + Math.min(Math.max(qx, qy), 0)) // distância até a borda
      let vx = -px * ZOOM
      let vy = -py * ZOOM
      if (inside > 0 && inside < bevel) {
        // perfil de uma beirada convexa: forte na borda, some sem degrau no miolo
        const t = 1 - inside / bevel
        // edge < bevel/2: o fundo vai esticando até a borda (até ~10x), sem se dobrar
        const m = edge * t * t
        let nx: number
        let ny: number
        if (len > 0) {
          nx = (ox / len) * Math.sign(px)
          ny = (oy / len) * Math.sign(py)
        } else if (qx > qy) {
          nx = Math.sign(px)
          ny = 0
        } else {
          nx = 0
          ny = Math.sign(py)
        }
        vx -= nx * m
        vy -= ny * m
      }
      const k = (j * w + i) * 4
      d[k] = Math.round(128 + (127 * vx) / max)
      d[k + 1] = Math.round(128 + (127 * vy) / max)
      d[k + 2] = 128
      d[k + 3] = 255
    }
  }
  x.putImageData(im, 0, 0)
  return { url: c.toDataURL('image/png'), max }
}

const el = (name: string, attrs: Record<string, string | number>) => {
  const e = document.createElementNS(NS, name)
  for (const k in attrs) e.setAttribute(k, String(attrs[k]))
  return e
}

/** Cria (uma vez) o filtro para este tamanho e devolve o id. */
function filterFor(w: number, h: number, r: number): string | null {
  const id = `lq${w}x${h}r${r}`
  if (made.has(id)) return id
  const map = lensMap(w, h, r)
  if (!map) return null
  // feDisplacementMap desloca scale × (cor − 0,5); a cor vai de 1/255 a 254/255 ⇒ desvio máx. ≈ scale/2
  const s = map.max * 2
  const f = el('filter', {
    id,
    x: 0,
    y: 0,
    width: w,
    height: h,
    filterUnits: 'userSpaceOnUse',
    primitiveUnits: 'userSpaceOnUse',
    'color-interpolation-filters': 'sRGB',
  })
  f.appendChild(el('feImage', { href: map.url, x: 0, y: 0, width: w, height: h, preserveAspectRatio: 'none', result: 'map' }))
  const chan: [string, number, string][] = [
    ['r', s * (1 + CA), '1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0'],
    ['g', s, '0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0'],
    ['b', s * (1 - CA), '0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0'],
  ]
  for (const [n, scale, m] of chan) {
    f.appendChild(
      el('feDisplacementMap', { in: 'SourceGraphic', in2: 'map', scale: scale.toFixed(2), xChannelSelector: 'R', yChannelSelector: 'G', result: `d${n}` }),
    )
    f.appendChild(el('feColorMatrix', { in: `d${n}`, type: 'matrix', values: m, result: n }))
  }
  f.appendChild(el('feComposite', { in: 'r', in2: 'g', operator: 'arithmetic', k1: 0, k2: 1, k3: 1, k4: 0, result: 'rg' }))
  f.appendChild(el('feComposite', { in: 'rg', in2: 'b', operator: 'arithmetic', k1: 0, k2: 1, k3: 1, k4: 0 }))
  ensureDefs().appendChild(f)
  made.add(id)
  return id
}

function apply(node: HTMLElement) {
  const w = node.offsetWidth
  const h = node.offsetHeight
  if (w < 12 || h < 12) return
  const r = Math.round(Math.min(parseFloat(getComputedStyle(node).borderTopLeftRadius) || 20, w / 2, h / 2))
  const id = filterFor(w, h, r)
  if (!id) return
  // o tom (saturação/brilho) vem do CSS, por tema: --lq-tone
  const v = `url(#${id}) var(--lq-tone)`
  node.style.setProperty('backdrop-filter', v)
  node.style.setProperty('-webkit-backdrop-filter', v)
}

let ro: ResizeObserver | null = null

/** Liga o vidro líquido num elemento. Devolve a função de desligar. Sem suporte, não faz nada. */
export function liquify(node: HTMLElement): () => void {
  if (!liquidSupported()) return () => {}
  ro ??= new ResizeObserver((entries) => {
    for (const e of entries) apply(e.target as HTMLElement)
  })
  ro.observe(node)
  apply(node)
  return () => ro?.unobserve(node)
}
