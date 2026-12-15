// Fundo de bolhas (o que o vidro refrata): ligar/desligar e cor. Vale para o aparelho.

export interface Fundo {
  on: boolean
  /** Cor das bolhas; vazio = usa a cor de destaque. */
  color: string
}

const KEY = 'fundo'
const DEFAULT: Fundo = { on: true, color: '' }

export function loadFundo(): Fundo {
  try {
    return { ...DEFAULT, ...(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Fundo>) }
  } catch {
    return DEFAULT
  }
}

export function saveFundo(f: Fundo) {
  localStorage.setItem(KEY, JSON.stringify(f))
  window.dispatchEvent(new Event('fundochange'))
}
