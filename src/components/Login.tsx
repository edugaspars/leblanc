import { useState } from 'react'
import { signIn, type Account } from '../lib/account'

const BASE = import.meta.env.BASE_URL
const ICON = `${BASE}icon.svg`

export function Login({ onSignedIn }: { onSignedIn: (a: Account) => void }) {
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)

  const go = async () => {
    setBusy(true)
    setMsg(null)
    try {
      onSignedIn(await signIn())
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e))
      setBusy(false)
    }
  }

  return (
    <div className="login">
      <div className="login-box">
        <img src={ICON} alt="" width={64} height={64} />
        <h1>Tarefas</h1>
        <p className="hint">
          Entre com a sua conta Google. Suas tarefas ficam salvas numa pasta privada do app no seu Google Drive: só
          você tem acesso, e o app não enxerga os seus outros arquivos.
        </p>
        <button className="btn primary big" onClick={() => void go()} disabled={busy || !navigator.onLine}>
          {busy ? 'Aguardando o Google…' : 'Entrar com Google'}
        </button>
        {!navigator.onLine && <p className="hint">Conecte-se à internet para entrar pela primeira vez.</p>}
        {msg && <p className="error">{msg}</p>}
        <p className="legal-links">
          <a href={`${BASE}privacidade.html`}>Política de Privacidade</a> ·{' '}
          <a href={`${BASE}termos.html`}>Termos de Serviço</a>
        </p>
      </div>
    </div>
  )
}
