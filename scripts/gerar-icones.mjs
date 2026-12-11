// Gera os ícones PNG do PWA a partir de public/icon.svg (usa o Playwright).
// Uso: node scripts/gerar-icones.mjs
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
const { chromium } = createRequire(import.meta.url)('playwright')

const svg = readFileSync(new URL('../public/icon.svg', import.meta.url), 'utf8')
const out = (name) => new URL(`../public/${name}`, import.meta.url).pathname

const browser = await chromium.launch()
const page = await browser.newPage()
async function render(name, size, { padding = 0, bg = 'transparent' } = {}) {
  await page.setViewportSize({ width: size, height: size })
  const inner = size - padding * 2
  await page.setContent(
    `<body style="margin:0;background:${bg};display:flex;align-items:center;justify-content:center;width:${size}px;height:${size}px">` +
      `<div style="width:${inner}px;height:${inner}px">${svg.replace('<svg ', '<svg width="100%" height="100%" ')}</div></body>`,
  )
  await page.screenshot({ path: out(name), omitBackground: bg === 'transparent' })
}
await render('pwa-192.png', 192)
await render('pwa-512.png', 512)
await render('pwa-maskable-512.png', 512, { padding: 52, bg: '#4f46e5' })
await render('apple-touch-icon.png', 180, { bg: '#4f46e5' })
await browser.close()
console.log('Ícones gerados em public/')
