/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** ID do cliente OAuth do Google (público). Sem ele, o app roda em modo demonstração. */
  readonly VITE_GOOGLE_CLIENT_ID?: string
}
