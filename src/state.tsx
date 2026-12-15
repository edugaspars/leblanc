import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { addDays, todayISO } from './lib/dates'
import { firstOccurrence, nextDueAfterCompletion } from './lib/recurrence'
import type { DataStore, SyncStatus } from './lib/store'
import { newTask, uid, type Project, type ProjectPatch, type Status, type Task, type TaskPatch } from './lib/types'

export type View = 'semana' | 'mes' | 'lista' | 'status' | 'arquivo'

/** Quantas alterações o desfazer guarda. */
const HISTORY_MAX = 30
/** Recorrente em aberto só aparece nas visões quando falta isto (ou quando o mês dela começa). */
const RECURRING_LEAD_DAYS = 7

interface Snapshot {
  tasks: Task[]
  projects: Project[]
}

/**
 * Próxima ocorrência de uma tarefa recorrente que ainda não é hora de aparecer:
 * está aguardando início, falta mais de uma semana e o mês dela ainda não começou.
 */
export function isFarRecurring(t: Task, today = todayISO()): boolean {
  if (!t.recurrence || t.status !== 'aguardando' || !t.due_date) return false
  return t.due_date > addDays(today, RECURRING_LEAD_DAYS) && t.due_date.slice(0, 7) > today.slice(0, 7)
}

/** Uma tarefa concluída vai para o arquivo depois deste tempo. */
const ARCHIVE_AFTER_MS = 7 * 24 * 60 * 60 * 1000

interface AppState {
  loading: boolean
  error: string | null
  projects: Project[]
  /** Todas as tarefas, inclusive arquivadas, respeitando o modo apresentação. */
  tasks: Task[]
  /** Tarefas não arquivadas, respeitando modo apresentação e filtro de projeto. */
  activeTasks: Task[]
  /** Como activeTasks, mas incluindo as recorrentes ainda distantes (para calendário e navegação de semanas). */
  calendarTasks: Task[]
  /** Projetos visíveis (no modo apresentação, só os marcados). */
  visibleProjects: Project[]
  projectById: Map<string, Project>
  projectFilter: string
  setProjectFilter: (id: string) => void
  presentation: boolean
  setPresentation: (on: boolean) => void
  saveTask: (t: Task) => Promise<void>
  patchTask: (id: string, patch: TaskPatch) => Promise<void>
  setStatus: (t: Task, status: Status) => Promise<void>
  deleteTask: (id: string) => Promise<void>
  saveProject: (p: Project) => Promise<void>
  patchProject: (id: string, patch: ProjectPatch) => Promise<void>
  deleteProject: (id: string) => Promise<void>
  dismissError: () => void
  undo: () => Promise<void>
  redo: () => Promise<void>
  canUndo: boolean
  canRedo: boolean
  store: DataStore
  sync: { status: SyncStatus; error?: string }
}

const Ctx = createContext<AppState | null>(null)

export const useApp = () => {
  const v = useContext(Ctx)
  if (!v) throw new Error('useApp fora do AppProvider')
  return v
}

const usePersisted = <T,>(key: string, initial: T) => {
  const [value, setValue] = useState<T>(() => {
    const raw = localStorage.getItem(key)
    return raw === null ? initial : (JSON.parse(raw) as T)
  })
  useEffect(() => localStorage.setItem(key, JSON.stringify(value)), [key, value])
  return [value, setValue] as const
}

function upsert<T extends { id: string }>(list: T[], row: T): T[] {
  const i = list.findIndex((x) => x.id === row.id)
  if (i === -1) return [...list, row]
  const copy = list.slice()
  copy[i] = row
  return copy
}

function useSyncStatus(store: DataStore) {
  const [sync, setSync] = useState<{ status: SyncStatus; error?: string }>({ status: 'synced' })
  useEffect(() => store.onStatus((status, error) => setSync({ status, error })), [store])
  return sync
}

export function AppProvider({ children, store }: { children: ReactNode; store: DataStore }) {
  const sync = useSyncStatus(store)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [projects, setProjects] = useState<Project[]>([])
  const [allTasks, setAllTasks] = useState<Task[]>([])
  const [projectFilter, setProjectFilter] = usePersisted('filtro-projeto', 'todos')
  // o modo apresentação vale só para este aparelho
  const [presentation, setPresentation] = usePersisted('modo-apresentacao', false)

  const fail = useCallback((e: unknown) => {
    setError(e instanceof Error ? e.message : String(e))
  }, [])

  // ---------------- desfazer / refazer ----------------
  const tasksRef = useRef<Task[]>([])
  const projectsRef = useRef<Project[]>([])
  tasksRef.current = allTasks
  projectsRef.current = projects
  const undoStack = useRef<Snapshot[]>([])
  const redoStack = useRef<Snapshot[]>([])
  const lastRemember = useRef(0)
  const [histVer, setHistVer] = useState(0)

  /** Guarda o estado de antes de uma ação. Passos seguidos em menos de 0,6 s (uma ação com várias gravações) contam como um só. */
  const remember = useCallback(() => {
    const now = Date.now()
    const grouped = now - lastRemember.current < 600 && undoStack.current.length > 0
    lastRemember.current = now
    if (grouped) return
    undoStack.current.push({ tasks: tasksRef.current, projects: projectsRef.current })
    if (undoStack.current.length > HISTORY_MAX) undoStack.current.shift()
    redoStack.current = []
    setHistVer((v) => v + 1)
  }, [])

  const reload = useCallback(async () => {
    try {
      const data = await store.loadAll()
      setProjects(data.projects)
      setAllTasks(data.tasks)
      // arquivamento automático das concluídas há mais de 7 dias
      const limit = Date.now() - ARCHIVE_AFTER_MS
      const now = new Date().toISOString()
      const stale = data.tasks.filter(
        (t) =>
          t.status === 'concluida' && !t.archived_at && t.completed_at && new Date(t.completed_at).getTime() < limit,
      )
      if (stale.length) {
        setAllTasks((list) => list.map((t) => (stale.some((s) => s.id === t.id) ? { ...t, archived_at: now } : t)))
        await Promise.all(stale.map((t) => store.updateTask(t.id, { archived_at: now })))
      }
    } catch (e) {
      fail(e)
    } finally {
      setLoading(false)
    }
  }, [store, fail])

  useEffect(() => {
    void reload()
    return store.subscribe(() => void reload())
  }, [store, reload])

  // ---------------- ações (atualização otimista + gravação) ----------------

  const patchTask = useCallback(
    async (id: string, patch: TaskPatch) => {
      remember()
      setAllTasks((l) => l.map((t) => (t.id === id ? { ...t, ...patch } : t)))
      try {
        await store.updateTask(id, patch)
      } catch (e) {
        fail(e)
        void reload()
      }
    },
    [store, fail, reload, remember],
  )

  const insertTask = useCallback(
    async (t: Task) => {
      remember()
      setAllTasks((l) => upsert(l, t))
      try {
        await store.insertTask(t)
      } catch (e) {
        fail(e)
        void reload()
      }
    },
    [store, fail, reload, remember],
  )

  const setStatus = useCallback(
    async (t: Task, status: Status) => {
      if (status === t.status) return
      remember()
      if (status === 'concluida') {
        const patch: TaskPatch = { status, completed_at: new Date().toISOString() }
        if (t.recurrence) {
          // a recorrência passa para a próxima tarefa; esta fica como registro
          patch.recurrence = null
          await insertTask(
            newTask({
              project_id: t.project_id,
              title: t.title,
              notes: t.notes,
              assignee: t.assignee,
              priority: t.priority,
              recurrence: t.recurrence,
              checklist: t.checklist.map((c) => ({ ...c, id: uid(), done: false })),
              due_date: nextDueAfterCompletion(t.due_date, t.recurrence, todayISO()),
            }),
          )
        }
        await patchTask(t.id, patch)
      } else {
        await patchTask(t.id, { status, completed_at: null, archived_at: null })
      }
    },
    [insertTask, patchTask, remember],
  )

  const saveTask = useCallback(
    async (t: Task) => {
      remember()
      const task = { ...t, title: t.title.trim() || 'Sem título' }
      if (task.recurrence && !task.due_date) task.due_date = firstOccurrence(todayISO(), task.recurrence)
      const existing = allTasks.find((x) => x.id === t.id)
      if (!existing) return insertTask(task)
      const statusChanged = existing.status !== task.status
      // gravar os campos; a troca de status passa por setStatus (recorrência, datas)
      const fields: TaskPatch = {
        project_id: task.project_id,
        title: task.title,
        notes: task.notes,
        assignee: task.assignee,
        due_date: task.due_date,
        priority: task.priority,
        checklist: task.checklist,
        recurrence: task.recurrence,
      }
      await patchTask(task.id, fields)
      if (statusChanged) await setStatus({ ...existing, ...fields }, task.status)
    },
    [allTasks, insertTask, patchTask, setStatus, remember],
  )

  const deleteTask = useCallback(
    async (id: string) => {
      remember()
      setAllTasks((l) => l.filter((t) => t.id !== id))
      try {
        await store.deleteTask(id)
      } catch (e) {
        fail(e)
        void reload()
      }
    },
    [store, fail, reload, remember],
  )

  const saveProject = useCallback(
    async (p: Project) => {
      remember()
      setProjects((l) => upsert(l, p))
      try {
        await store.insertProject(p)
      } catch (e) {
        fail(e)
        void reload()
      }
    },
    [store, fail, reload, remember],
  )

  const patchProject = useCallback(
    async (id: string, patch: ProjectPatch) => {
      remember()
      setProjects((l) => l.map((p) => (p.id === id ? { ...p, ...patch } : p)))
      try {
        await store.updateProject(id, patch)
      } catch (e) {
        fail(e)
        void reload()
      }
    },
    [store, fail, reload, remember],
  )

  const deleteProject = useCallback(
    async (id: string) => {
      remember()
      setProjects((l) => l.filter((p) => p.id !== id))
      setAllTasks((l) => l.map((t) => (t.project_id === id ? { ...t, project_id: null } : t)))
      if (projectFilter === id) setProjectFilter('todos')
      try {
        await store.deleteProject(id)
      } catch (e) {
        fail(e)
        void reload()
      }
    },
    [store, fail, reload, projectFilter, setProjectFilter, remember],
  )

  /** Leva a base do estado atual até o instantâneo `snap`, gravando só as diferenças. */
  const restore = useCallback(
    async (snap: Snapshot) => {
      const curT = tasksRef.current
      const curP = projectsRef.current
      setAllTasks(snap.tasks)
      setProjects(snap.projects)
      try {
        const strip = <T extends { id: string; created_at: string }>(x: T) => {
          const { id: _id, created_at: _c, ...rest } = x
          void _id
          void _c
          return rest
        }
        for (const p of snap.projects) {
          const cur = curP.find((x) => x.id === p.id)
          if (!cur) await store.insertProject(p)
          else if (JSON.stringify(cur) !== JSON.stringify(p)) await store.updateProject(p.id, strip(p))
        }
        for (const t of snap.tasks) {
          const cur = curT.find((x) => x.id === t.id)
          if (!cur) await store.insertTask(t)
          else if (JSON.stringify(cur) !== JSON.stringify(t)) await store.updateTask(t.id, strip(t))
        }
        for (const t of curT) if (!snap.tasks.some((x) => x.id === t.id)) await store.deleteTask(t.id)
        for (const p of curP) if (!snap.projects.some((x) => x.id === p.id)) await store.deleteProject(p.id)
      } catch (e) {
        fail(e)
        void reload()
      }
    },
    [store, fail, reload],
  )

  const undo = useCallback(async () => {
    const snap = undoStack.current.pop()
    if (!snap) return
    redoStack.current.push({ tasks: tasksRef.current, projects: projectsRef.current })
    lastRemember.current = 0
    setHistVer((v) => v + 1)
    await restore(snap)
  }, [restore])

  const redo = useCallback(async () => {
    const snap = redoStack.current.pop()
    if (!snap) return
    undoStack.current.push({ tasks: tasksRef.current, projects: projectsRef.current })
    lastRemember.current = 0
    setHistVer((v) => v + 1)
    await restore(snap)
  }, [restore])

  // ---------------- dados derivados ----------------

  const value = useMemo<AppState>(() => {
    const sorted = projects.slice().sort((a, b) => a.position - b.position || a.created_at.localeCompare(b.created_at))
    const visibleProjects = presentation ? sorted.filter((p) => p.show_in_presentation) : sorted
    const visibleIds = new Set(visibleProjects.map((p) => p.id))
    const tasks = presentation ? allTasks.filter((t) => t.project_id && visibleIds.has(t.project_id)) : allTasks
    const filter = projectFilter === 'todos' || projectFilter === 'sem' || visibleIds.has(projectFilter) ? projectFilter : 'todos'
    const calendarTasks = tasks.filter(
      (t) =>
        !t.archived_at &&
        (filter === 'todos' || (filter === 'sem' ? !t.project_id : t.project_id === filter)),
    )
    const today = todayISO()
    const activeTasks = calendarTasks.filter((t) => !isFarRecurring(t, today))
    return {
      loading,
      error,
      projects: sorted,
      tasks,
      activeTasks,
      calendarTasks,
      visibleProjects,
      projectById: new Map(sorted.map((p) => [p.id, p])),
      projectFilter: filter,
      setProjectFilter,
      presentation,
      setPresentation,
      saveTask,
      patchTask,
      setStatus,
      deleteTask,
      saveProject,
      patchProject,
      deleteProject,
      dismissError: () => setError(null),
      undo,
      redo,
      canUndo: undoStack.current.length > 0,
      canRedo: redoStack.current.length > 0,
      store,
      sync,
    }
  }, [
    loading,
    error,
    projects,
    allTasks,
    projectFilter,
    setProjectFilter,
    presentation,
    setPresentation,
    saveTask,
    patchTask,
    setStatus,
    deleteTask,
    saveProject,
    patchProject,
    deleteProject,
    undo,
    redo,
    histVer,
    store,
    sync,
  ])

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
