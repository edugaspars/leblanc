// Login com Google Identity Services (GIS), modelo de token no navegador.
// Só pede o escopo drive.appdata: o app enxerga apenas a própria pasta oculta
// no Drive do usuário, nunca os arquivos dele.

export const CLIENT_ID = (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined)?.trim() || ''
export const SCOPE = 'https://www.googleapis.com/auth/drive.appdata'

interface TokenResponse {
  access_token?: string
  expires_in?: number
  error?: string
  error_description?: string
}

interface TokenClient {
  requestAccessToken(overrides?: { prompt?: string; login_hint?: string }): void
}

interface GoogleOAuth2 {
  initTokenClient(config: {
    client_id: string
    scope: string
    callback: (r: TokenResponse) => void
    error_callback?: (e: { type: string; message?: string }) => void
  }): TokenClient
  revoke(token: string, done?: () => void): void
}

declare global {
  interface Window {
    google?: { accounts: { oauth2: GoogleOAuth2 } }
  }
}

let scriptPromise: Promise<void> | null = null

function loadScript(): Promise<void> {
  if (window.google?.accounts?.oauth2) return Promise.resolve()
  scriptPromise ??= new Promise<void>((resolve, reject) => {
    const s = document.createElement('script')
    s.src = 'https://accounts.google.com/gsi/client'
    s.async = true
    s.onload = () => resolve()
    s.onerror = () => {
      scriptPromise = null
      reject(new Error('Não consegui carregar o login do Google. Verifique a internet.'))
    }
    document.head.appendChild(s)
  })
  return scriptPromise
}

let token: string | null = null
let expiresAt = 0

export const hasValidToken = () => !!token && Date.now() < expiresAt - 60_000
/** Sem token, ou com menos de 10 minutos de validade: vale renovar no próximo toque do usuário. */
export const needsRenewal = () => !token || Date.now() > expiresAt - 10 * 60_000
export const currentToken = () => (hasValidToken() ? token : null)

/** Descarta o token atual (por exemplo, depois de um 401). */
export function dropToken() {
  token = null
  expiresAt = 0
}

/**
 * Pede um token de acesso.
 * - interactive = true: chamado a partir de um clique; abre a janela do Google se preciso.
 * - interactive = false: tenta renovar sem mostrar nada; pode falhar (o navegador
 *   bloqueia janelas que não vieram de um clique), e aí o app pede "Reconectar".
 */
export async function requestToken(opts: { interactive: boolean; hint?: string; force?: boolean }): Promise<string> {
  if (!opts.force && hasValidToken()) return token!
  if (!navigator.onLine) throw new Error('offline')
  await loadScript()
  return new Promise<string>((resolve, reject) => {
    const client = window.google!.accounts.oauth2.initTokenClient({
      client_id: CLIENT_ID,
      scope: SCOPE,
      callback: (r) => {
        if (r.error || !r.access_token) {
          reject(new Error(r.error_description || r.error || 'Login cancelado.'))
          return
        }
        token = r.access_token
        expiresAt = Date.now() + (r.expires_in ?? 3600) * 1000
        resolve(token)
      },
      error_callback: (e) =>
        reject(new Error(e.type === 'popup_closed' ? 'A janela do Google foi fechada.' : e.message || e.type)),
    })
    client.requestAccessToken({ prompt: opts.interactive ? '' : 'none', login_hint: opts.hint })
  })
}

export async function revokeToken() {
  const t = token
  dropToken()
  if (!t) return
  try {
    await loadScript()
    await new Promise<void>((resolve) => window.google!.accounts.oauth2.revoke(t, resolve))
  } catch {
    // sem internet: o token expira sozinho em até 1 hora
  }
}
