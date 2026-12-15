import { useState } from 'react'
import { ACCENTS, loadTheme, saveTheme, type Theme, type ThemeMode } from '../lib/theme'
import { Icon } from './Icon'
import { Modal } from './Modal'

const MODES: { id: ThemeMode; label: string }[] = [
  { id: 'system', label: 'Automático' },
  { id: 'light', label: 'Claro' },
  { id: 'dark', label: 'Escuro' },
]

export function AppearanceDialog({ onClose }: { onClose: () => void }) {
  const [theme, setTheme] = useState<Theme>(loadTheme)
  const update = (patch: Partial<Theme>) => {
    const next = { ...theme, ...patch }
    setTheme(next)
    saveTheme(next)
  }

  return (
    <Modal title="Aparência" onClose={onClose}>
      <div className="field">
        <span>Tema</span>
        <div className="segmented">
          {MODES.map((m) => (
            <button key={m.id} className={theme.mode === m.id ? 'on' : ''} onClick={() => update({ mode: m.id })}>
              {m.label}
            </button>
          ))}
        </div>
      </div>
      <div className="field">
        <span>Cor de destaque</span>
        <div className="swatches">
          {ACCENTS.map((a) => (
            <button
              key={a.value}
              className={`swatch${theme.accent === a.value ? ' on' : ''}`}
              style={{ background: a.value }}
              title={a.name}
              aria-label={a.name}
              onClick={() => update({ accent: a.value })}
            >
              {theme.accent === a.value && <Icon name="check" size={16} />}
            </button>
          ))}
        </div>
      </div>
      <p className="hint">A aparência vale para este aparelho.</p>
    </Modal>
  )
}
