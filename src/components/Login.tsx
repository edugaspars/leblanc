import { useState } from 'react'
import { supabase } from '../lib/store'

export function Login({ error }: { error?: string | null }) {
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(error ?? null)

  const signIn = async () => {
    if (!supabase) return
    setBusy(true)
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin },
    })
    if (error) {
      setMsg(error.message)
      setBusy(false)
    }
  }

  return (
    <div className="login">
      <div className="login-box">
        <img src="/icon.svg" alt="" width={64} height={64} />
        <h1>Tarefas</h1>
        <p className="hint">Entre com a sua conta Google para ver e sincronizar suas tarefas.</p>
        <button className="btn primary big" onClick={() => void signIn()} disabled={busy}>
          {busy ? 'Abrindo o Google…' : 'Entrar com Google'}
        </button>
        {msg && <p className="error">{msg}</p>}
      </div>
    </div>
  )
}
