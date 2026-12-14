import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { todayISO } from './lib/dates'
import { firstOccurrence, nextDueAfterCompletion } from './lib/recurrence'
import type { DataStore, SyncStatus } from './lib/store'
import { newTask, uid, type Project, type ProjectPatch, type Status, type Task, type TaskPatch } from './lib/types'

export type View = 'semana' | 'lista' | 'status' | 'arquivo'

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
      setAllTasks((l) => l.map((t) => (t.id === id ? { ...t, ...patch } : t)))
      try {
        await store.updateTask(id, patch)
      } catch (e) {
        fail(e)
        void reload()
      }
    },
    [store, fail, reload],
  )

  const insertTask = useCallback(
    async (t: Task) => {
      setAllTasks((l) => upsert(l, t))
      try {
        await store.insertTask(t)
      } catch (e) {
        fail(e)
        void reload()
      }
    },
    [store, fail, reload],
  )

  const setStatus = useCallback(
    async (t: Task, status: Status) => {
      if (status === t.status) return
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
    [insertTask, patchTask],
  )

  const saveTask = useCallback(
    async (t: Task) => {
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
    [allTasks, insertTask, patchTask, setStatus],
  )

  const deleteTask = useCallback(
    async (id: string) => {
      setAllTasks((l) => l.filter((t) => t.id !== id))
      try {
        await store.deleteTask(id)
      } catch (e) {
        fail(e)
        void reload()
      }
    },
    [store, fail, reload],
  )

  const saveProject = useCallback(
    async (p: Project) => {
      setProjects((l) => upsert(l, p))
      try {
        await store.insertProject(p)
      } catch (e) {
        fail(e)
        void reload()
      }
    },
    [store, fail, reload],
  )

  const patchProject = useCallback(
    async (id: string, patch: ProjectPatch) => {
      setProjects((l) => l.map((p) => (p.id === id ? { ...p, ...patch } : p)))
      try {
        await store.updateProject(id, patch)
      } catch (e) {
        fail(e)
        void reload()
      }
    },
    [store, fail, reload],
  )

  const deleteProject = useCallback(
    async (id: string) => {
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
    [store, fail, reload, projectFilter, setProjectFilter],
  )

  // ---------------- dados derivados ----------------

  const value = useMemo<AppState>(() => {
    const sorted = projects.slice().sort((a, b) => a.position - b.position || a.created_at.localeCompare(b.created_at))
    const visibleProjects = presentation ? sorted.filter((p) => p.show_in_presentation) : sorted
    const visibleIds = new Set(visibleProjects.map((p) => p.id))
    const tasks = presentation ? allTasks.filter((t) => t.project_id && visibleIds.has(t.project_id)) : allTasks
    const filter = projectFilter === 'todos' || projectFilter === 'sem' || visibleIds.has(projectFilter) ? projectFilter : 'todos'
    const activeTasks = tasks.filter(
      (t) =>
        !t.archived_at &&
        (filter === 'todos' || (filter === 'sem' ? !t.project_id : t.project_id === filter)),
    )
    return {
      loading,
      error,
      projects: sorted,
      tasks,
      activeTasks,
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
    store,
    sync,
  ])

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
