// Acesso ao arquivo de dados na pasta oculta do app no Google Drive (appDataFolder).

const API = 'https://www.googleapis.com/drive/v3'
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3'
export const FILE_NAME = 'tarefas.json'

export class AuthError extends Error {
  constructor() {
    super('A sessão do Google expirou.')
  }
}

async function call(token: string, url: string, init: RequestInit = {}): Promise<Response> {
  const res = await fetch(url, {
    ...init,
    headers: { ...(init.headers ?? {}), Authorization: `Bearer ${token}` },
  })
  if (res.status === 401) throw new AuthError()
  if (!res.ok) {
    let msg = `${res.status}`
    try {
      const body = (await res.json()) as { error?: { message?: string } }
      msg = body.error?.message ?? msg
    } catch {
      // corpo não é JSON
    }
    throw new Error(`Google Drive: ${msg}`)
  }
  return res
}

export interface RemoteFile {
  id: string
  version: string
}

export interface DriveUser {
  email: string
  name: string
}

export async function getUser(token: string): Promise<DriveUser> {
  const res = await call(token, `${API}/about?fields=user(displayName,emailAddress)`)
  const { user } = (await res.json()) as { user: { displayName?: string; emailAddress?: string } }
  return { email: user.emailAddress ?? '', name: user.displayName ?? '' }
}

export async function findFile(token: string): Promise<RemoteFile | null> {
  const q = encodeURIComponent(`name = '${FILE_NAME}' and trashed = false`)
  const res = await call(
    token,
    `${API}/files?spaces=appDataFolder&q=${q}&fields=files(id,version)&orderBy=createdTime&pageSize=10`,
  )
  const { files } = (await res.json()) as { files: RemoteFile[] }
  return files[0] ?? null
}

export async function download<T>(token: string, id: string): Promise<T> {
  const res = await call(token, `${API}/files/${id}?alt=media`)
  return (await res.json()) as T
}

export async function create(token: string, data: unknown): Promise<RemoteFile> {
  const boundary = 'tarefas' + Math.random().toString(36).slice(2)
  const body =
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n` +
    JSON.stringify({ name: FILE_NAME, parents: ['appDataFolder'], mimeType: 'application/json' }) +
    `\r\n--${boundary}\r\nContent-Type: application/json\r\n\r\n` +
    JSON.stringify(data) +
    `\r\n--${boundary}--`
  const res = await call(token, `${UPLOAD}/files?uploadType=multipart&fields=id,version`, {
    method: 'POST',
    headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
    body,
  })
  return (await res.json()) as RemoteFile
}

export async function update(token: string, id: string, data: unknown): Promise<RemoteFile> {
  const res = await call(token, `${UPLOAD}/files/${id}?uploadType=media&fields=id,version`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })
  return (await res.json()) as RemoteFile
}
