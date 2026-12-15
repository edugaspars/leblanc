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
        <img src={ICON} alt="" width={56} height={56} />
        <h1 className="wordmark big">Leblanc</h1>
        <p className="tagline">Suas tarefas, com a mente leve.</p>
        <p className="hint">
          Entre com a sua conta Google. As tarefas ficam numa pasta privada do app no seu Google Drive; o app não vê os
          seus outros arquivos.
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
