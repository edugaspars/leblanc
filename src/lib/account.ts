import { getUser } from './drive'
import { requestToken, revokeToken } from './google'

/** Conta Google conectada neste aparelho (só e-mail e nome; o token fica em memória). */
export interface Account {
  email: string
  name: string
}

const KEY = 'conta-google'

export function savedAccount(): Account | null {
  const raw = localStorage.getItem(KEY)
  return raw ? (JSON.parse(raw) as Account) : null
}

/** Abre a janela do Google (precisa vir de um clique) e descobre quem entrou. */
export async function signIn(): Promise<Account> {
  const token = await requestToken({ interactive: true })
  const user = await getUser(token)
  if (!user.email) throw new Error('Não consegui identificar a conta Google.')
  const account = { email: user.email, name: user.name }
  localStorage.setItem(KEY, JSON.stringify(account))
  return account
}

export async function signOut() {
  localStorage.removeItem(KEY)
  await revokeToken()
}
