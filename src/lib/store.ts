import { addDays, todayISO } from './dates'
import * as drive from './drive'
import { currentToken, dropToken, needsRenewal, requestToken } from './google'
import { emptySnapshot, merge, sameData, type Snapshot } from './merge'
import { firstOccurrence } from './recurrence'
import { newProject, newTask, uid, type Project, type ProjectPatch, type Task, type TaskPatch } from './types'

/**
 * Situação da sincronização, mostrada no cabeçalho.
 * - demo: modo demonstração, nada sai do navegador
 * - synced: tudo salvo no Drive
 * - syncing: enviando ou buscando
 * - pending: há alterações só neste aparelho (vão subir em seguida)
 * - offline: sem internet; as alterações ficam guardadas e sobem quando voltar
 * - reconnect: a sessão do Google expirou; precisa de um clique para renovar
 * - error: o Drive recusou (mensagem em `syncError`)
 */
export type SyncStatus = 'demo' | 'synced' | 'syncing' | 'pending' | 'offline' | 'reconnect' | 'error'

export interface DataStore {
  mode: 'drive' | 'demo'
  loadAll(): Promise<{ projects: Project[]; tasks: Task[] }>
  insertTask(t: Task): Promise<void>
  updateTask(id: string, patch: TaskPatch): Promise<void>
  deleteTask(id: string): Promise<void>
  insertProject(p: Project): Promise<void>
  updateProject(id: string, patch: ProjectPatch): Promise<void>
  deleteProject(id: string): Promise<void>
  /** Avisa quando os dados mudaram por fora (outro aparelho ou aba). */
  subscribe(onReload: () => void): () => void
  /** Acompanha a sincronização. */
  onStatus(fn: (s: SyncStatus, error?: string) => void): () => void
  /** Força uma sincronização agora (interactive = veio de um clique). */
  syncNow(interactive?: boolean): Promise<void>
  hasUnsyncedChanges(): boolean
  /** Para a sincronização e, se pedido, apaga a cópia local. */
  close(clearLocal: boolean): void
}

const now = () => new Date().toISOString()

// ---------------------------------------------------------------------
// Núcleo comum: os dados ficam no localStorage do aparelho
// ---------------------------------------------------------------------

interface LocalState {
  data: Snapshot
  /** há alterações locais que ainda não subiram */
  dirty: boolean
  /** versão do arquivo no Drive na última sincronização */
  remoteVersion: string | null
  /** já sincronizou ao menos uma vez neste aparelho */
  synced: boolean
}

function createLocal(key: string, initial: () => Snapshot, persistInitial = false) {
  const read = (): LocalState => {
    const raw = localStorage.getItem(key)
    if (raw) {
      const parsed = JSON.parse(raw) as LocalState | (Snapshot & { dirty?: undefined })
      if ('data' in parsed) return parsed
    }
    const fresh: LocalState = { data: initial(), dirty: false, remoteVersion: null, synced: false }
    // demonstração: grava já na primeira leitura, senão os ids de exemplo mudam a cada leitura
    if (persistInitial) localStorage.setItem(key, JSON.stringify(fresh))
    return fresh
  }
  const write = (s: LocalState) => localStorage.setItem(key, JSON.stringify(s))
  return { read, write, remove: () => localStorage.removeItem(key) }
}

type Local = ReturnType<typeof createLocal>

function mutations(local: Local, afterChange: () => void) {
  const change = (fn: (d: Snapshot) => void) => {
    const s = local.read()
    fn(s.data)
    s.dirty = true
    local.write(s)
    afterChange()
  }
  const tombstone = (d: Snapshot, id: string) => d.deleted.push({ id, deleted_at: now() })
  return {
    async loadAll() {
      const { data } = local.read()
      return { projects: data.projects, tasks: data.tasks }
    },
    async insertTask(t: Task) {
      change((d) => void d.tasks.push({ ...t, updated_at: now() }))
    },
    async updateTask(id: string, patch: TaskPatch) {
      change((d) => {
        d.tasks = d.tasks.map((t) => (t.id === id ? { ...t, ...patch, updated_at: now() } : t))
      })
    },
    async deleteTask(id: string) {
      change((d) => {
        d.tasks = d.tasks.filter((t) => t.id !== id)
        tombstone(d, id)
      })
    },
    async insertProject(p: Project) {
      change((d) => void d.projects.push({ ...p, updated_at: now() }))
    },
    async updateProject(id: string, patch: ProjectPatch) {
      change((d) => {
        d.projects = d.projects.map((p) => (p.id === id ? { ...p, ...patch, updated_at: now() } : p))
      })
    },
    async deleteProject(id: string) {
      change((d) => {
        d.projects = d.projects.filter((p) => p.id !== id)
        tombstone(d, id)
        const ts = now()
        d.tasks = d.tasks.map((t) => (t.project_id === id ? { ...t, project_id: null, updated_at: ts } : t))
      })
    },
  }
}

/** Outras abas do mesmo navegador. */
function watchStorage(key: string, fn: () => void) {
  const onStorage = (e: StorageEvent) => e.key === key && fn()
  window.addEventListener('storage', onStorage)
  return () => window.removeEventListener('storage', onStorage)
}

// ---------------------------------------------------------------------
// Modo demonstração
// ---------------------------------------------------------------------

const DEMO_KEY = 'tarefas-demo-v2'

function seedDemo(): Snapshot {
  const today = todayISO()
  const trabalho = newProject({ name: 'Trabalho', color: '#0ea5e9', show_in_presentation: true, position: 0 })
  const pessoal = newProject({ name: 'Pessoal', color: '#f97316', position: 1 })
  const weekly = { freq: 'weekly' as const, interval: 1, weekdays: [1] }
  return {
    ...emptySnapshot(),
    projects: [trabalho, pessoal],
    tasks: [
      newTask({
        title: 'Preparar apresentação do ciclo',
        project_id: trabalho.id,
        due_date: today,
        priority: 1,
        status: 'andamento',
        assignee: 'Eduardo',
        notes: 'Revisar os números antes de enviar.',
        checklist: [
          { id: uid(), text: 'Atualizar gráficos', done: true },
          { id: uid(), text: 'Revisar textos', done: false },
        ],
      }),
      newTask({ title: 'Aprovar orçamento com o gestor', project_id: trabalho.id, due_date: addDays(today, 2), status: 'aprovacao' }),
      newTask({ title: 'Reunião semanal', project_id: trabalho.id, due_date: firstOccurrence(today, weekly), recurrence: weekly }),
      newTask({ title: 'Pagar contas', project_id: pessoal.id, due_date: addDays(today, -1), priority: 1 }),
      newTask({ title: 'Marcar dentista', project_id: pessoal.id, priority: 3 }),
    ],
  }
}

export function createDemoStore(): DataStore {
  const local = createLocal(DEMO_KEY, seedDemo, true)
  return {
    mode: 'demo',
    ...mutations(local, () => {}),
    subscribe: (fn) => watchStorage(DEMO_KEY, fn),
    onStatus(fn) {
      fn('demo')
      return () => {}
    },
    async syncNow() {},
    hasUnsyncedChanges: () => false,
    close(clearLocal) {
      if (clearLocal) local.remove()
    },
  }
}

// ---------------------------------------------------------------------
// Google Drive: cópia local + sincronização com o arquivo no appDataFolder
// ---------------------------------------------------------------------

const POLL_MS = 30_000
const DEBOUNCE_MS = 1_500

function starterData(): Snapshot {
  return {
    ...emptySnapshot(),
    projects: [
      newProject({ name: 'Trabalho', color: '#0ea5e9', show_in_presentation: true, position: 0 }),
      newProject({ name: 'Pessoal', color: '#f97316', position: 1 }),
    ],
  }
}

export function createDriveStore(email: string): DataStore {
  const key = `tarefas-drive-v1:${email.toLowerCase()}`
  const local = createLocal(key, emptySnapshot)
  const reloadListeners = new Set<() => void>()
  const statusListeners = new Set<(s: SyncStatus, e?: string) => void>()
  let status: SyncStatus = local.read().dirty ? 'pending' : 'synced'
  let error: string | undefined
  let running: Promise<void> | null = null
  let again = false
  let timer: number | undefined
  let closed = false

  const setStatus = (s: SyncStatus, e?: string) => {
    status = s
    error = e
    statusListeners.forEach((fn) => fn(s, e))
  }
  const notifyReload = () => reloadListeners.forEach((fn) => fn())

  async function getToken(interactive: boolean): Promise<string | null> {
    const t = currentToken()
    if (t) return t
    try {
      return await requestToken({ interactive, hint: email })
    } catch {
      return null
    }
  }

  async function syncOnce(interactive: boolean) {
    if (!navigator.onLine) return setStatus('offline')
    const token = await getToken(interactive)
    if (!token) return setStatus('reconnect')
    setStatus('syncing')
    try {
      const state = local.read()
      const file = await drive.findFile(token)
      if (file && file.version === state.remoteVersion && !state.dirty) return setStatus('synced')

      let remote: Snapshot | null = null
      if (file) {
        const raw = await drive.download<Snapshot | ''>(token, file.id)
        remote = raw && typeof raw === 'object' ? { ...emptySnapshot(), ...raw } : emptySnapshot()
      }
      // primeira vez desta conta em qualquer aparelho: cria projetos iniciais
      const base = !remote && !state.synced && !state.dirty ? starterData() : state.data
      const merged = merge(base, remote ?? emptySnapshot())

      let version = file?.version ?? null
      if (!file) version = (await drive.create(token, merged)).version
      else if (!remote || !sameData(merged, remote)) version = (await drive.update(token, file.id, merged)).version

      // grava o resultado, preservando o que foi editado durante a sincronização
      const latest = local.read()
      const editedMeanwhile = !sameData(latest.data, state.data)
      const finalData = editedMeanwhile ? merge(latest.data, merged) : merged
      const changed = !sameData(finalData, state.data)
      local.write({ data: finalData, dirty: editedMeanwhile, remoteVersion: version, synced: true })
      if (changed) notifyReload()
      if (editedMeanwhile) again = true
      setStatus(editedMeanwhile ? 'pending' : 'synced')
    } catch (e) {
      if (e instanceof drive.AuthError) {
        dropToken()
        return setStatus('reconnect')
      }
      if (!navigator.onLine) return setStatus('offline')
      setStatus('error', e instanceof Error ? e.message : String(e))
    }
  }

  async function sync(interactive = false): Promise<void> {
    if (closed) return
    if (running) {
      again = true
      return running
    }
    running = (async () => {
      do {
        again = false
        await syncOnce(interactive)
        interactive = false
      } while (again && !closed && status !== 'reconnect' && status !== 'offline')
    })()
    try {
      await running
    } finally {
      running = null
    }
  }

  const schedule = () => {
    if (status !== 'reconnect' && status !== 'offline') setStatus('pending')
    window.clearTimeout(timer)
    timer = window.setTimeout(() => void sync(), DEBOUNCE_MS)
  }

  // gatilhos: internet voltou, app voltou para a frente, intervalo periódico
  const onOnline = () => void sync()
  const onOffline = () => setStatus('offline')
  const onVisible = () => document.visibilityState === 'visible' && void sync()
  // renovação invisível: o navegador só deixa o Google renovar a sessão a partir de um gesto
  // do usuário. Então, perto de vencer (ou já vencida), o próximo toque/tecla renova na hora,
  // sem precisar clicar no selo "Reconectar".
  let renewing = false
  let lastRenew = 0
  const onGesture = () => {
    if (closed || renewing || !navigator.onLine || !needsRenewal()) return
    if (Date.now() - lastRenew < 20_000) return // não insiste se a pessoa cancelou a janela
    lastRenew = Date.now()
    renewing = true
    requestToken({ interactive: true, hint: email, force: true })
      .then(() => sync())
      .catch(() => {})
      .finally(() => {
        renewing = false
      })
  }
  window.addEventListener('online', onOnline)
  window.addEventListener('offline', onOffline)
  document.addEventListener('visibilitychange', onVisible)
  window.addEventListener('pointerdown', onGesture, { capture: true, passive: true })
  window.addEventListener('keydown', onGesture, { capture: true, passive: true })
  const poll = window.setInterval(() => {
    if (document.visibilityState === 'visible' && status !== 'reconnect') void sync()
  }, POLL_MS)
  const stopStorage = watchStorage(key, notifyReload)

  // primeira sincronização logo ao abrir
  queueMicrotask(() => void sync())

  return {
    mode: 'drive',
    ...mutations(local, schedule),
    subscribe(fn) {
      reloadListeners.add(fn)
      return () => reloadListeners.delete(fn)
    },
    onStatus(fn) {
      statusListeners.add(fn)
      fn(status, error)
      return () => statusListeners.delete(fn)
    },
    syncNow: (interactive = false) => sync(interactive),
    hasUnsyncedChanges: () => local.read().dirty,
    close(clearLocal) {
      closed = true
      window.clearTimeout(timer)
      window.clearInterval(poll)
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('pointerdown', onGesture, { capture: true })
      window.removeEventListener('keydown', onGesture, { capture: true })
      stopStorage()
      if (clearLocal) local.remove()
    },
  }
}
