import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { addDays, todayISO } from './dates'
import { firstOccurrence } from './recurrence'
import { newProject, newTask, uid, type Project, type ProjectPatch, type Task, type TaskPatch } from './types'

export type Change =
  | { table: 'tasks'; type: 'upsert'; row: Task }
  | { table: 'projects'; type: 'upsert'; row: Project }
  | { table: 'tasks' | 'projects'; type: 'delete'; id: string }
  | { type: 'reload' }

export interface DataStore {
  mode: 'supabase' | 'local'
  loadAll(): Promise<{ projects: Project[]; tasks: Task[] }>
  insertTask(t: Task): Promise<void>
  updateTask(id: string, patch: TaskPatch): Promise<void>
  deleteTask(id: string): Promise<void>
  insertProject(p: Project): Promise<void>
  updateProject(id: string, patch: ProjectPatch): Promise<void>
  deleteProject(id: string): Promise<void>
  /** Avisa sobre mudanças feitas em outro aparelho ou aba. */
  subscribe(onChange: (c: Change) => void): () => void
}

// ---------------------------------------------------------------------
// Supabase
// ---------------------------------------------------------------------

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const supabase: SupabaseClient | null = url && key ? createClient(url, key) : null

function check<T extends { error: { message: string } | null }>(res: T): T {
  if (res.error) throw new Error(res.error.message)
  return res
}

function supabaseStore(sb: SupabaseClient): DataStore {
  return {
    mode: 'supabase',
    async loadAll() {
      const [p, t] = await Promise.all([
        sb.from('projects').select('*').order('position').order('created_at'),
        sb.from('tasks').select('*').order('created_at'),
      ])
      check(p)
      check(t)
      return { projects: (p.data ?? []) as Project[], tasks: (t.data ?? []) as Task[] }
    },
    async insertTask(t) {
      check(await sb.from('tasks').insert(t))
    },
    async updateTask(id, patch) {
      check(await sb.from('tasks').update(patch).eq('id', id))
    },
    async deleteTask(id) {
      check(await sb.from('tasks').delete().eq('id', id))
    },
    async insertProject(p) {
      check(await sb.from('projects').insert(p))
    },
    async updateProject(id, patch) {
      check(await sb.from('projects').update(patch).eq('id', id))
    },
    async deleteProject(id) {
      check(await sb.from('projects').delete().eq('id', id))
    },
    subscribe(onChange) {
      const channel = sb
        .channel('mudancas')
        .on('postgres_changes', { event: '*', schema: 'public' }, (payload) => {
          const table = payload.table as 'tasks' | 'projects'
          if (table !== 'tasks' && table !== 'projects') return
          if (payload.eventType === 'DELETE') {
            const id = (payload.old as { id?: string }).id
            if (id) onChange({ table, type: 'delete', id })
          } else {
            onChange({ table, type: 'upsert', row: payload.new } as Change)
          }
        })
        .subscribe()
      // ao voltar para o app (celular em segundo plano), recarrega tudo
      const onVisible = () => {
        if (document.visibilityState === 'visible') onChange({ type: 'reload' })
      }
      document.addEventListener('visibilitychange', onVisible)
      return () => {
        document.removeEventListener('visibilitychange', onVisible)
        void sb.removeChannel(channel)
      }
    },
  }
}

// ---------------------------------------------------------------------
// Modo demonstração: dados só neste navegador (localStorage)
// ---------------------------------------------------------------------

const LOCAL_KEY = 'tarefas-demo-v1'

interface LocalData {
  projects: Project[]
  tasks: Task[]
}

function seed(): LocalData {
  const today = todayISO()
  const trabalho = newProject({ name: 'Trabalho', color: '#0ea5e9', show_in_presentation: true, position: 0 })
  const pessoal = newProject({ name: 'Pessoal', color: '#f97316', position: 1 })
  const tasks = [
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
    newTask({
      title: 'Aprovar orçamento com o gestor',
      project_id: trabalho.id,
      due_date: addDays(today, 2),
      status: 'aprovacao',
    }),
    newTask({
      title: 'Reunião semanal',
      project_id: trabalho.id,
      due_date: firstOccurrence(today, { freq: 'weekly', interval: 1, weekdays: [1] }),
      recurrence: { freq: 'weekly', interval: 1, weekdays: [1] },
    }),
    newTask({ title: 'Pagar contas', project_id: pessoal.id, due_date: addDays(today, -1), priority: 1 }),
    newTask({ title: 'Marcar dentista', project_id: pessoal.id, priority: 3 }),
  ]
  return { projects: [trabalho, pessoal], tasks }
}

function localStore(): DataStore {
  const read = (): LocalData => {
    const raw = localStorage.getItem(LOCAL_KEY)
    if (raw) return JSON.parse(raw) as LocalData
    const data = seed()
    localStorage.setItem(LOCAL_KEY, JSON.stringify(data))
    return data
  }
  const write = (fn: (d: LocalData) => void) => {
    const d = read()
    fn(d)
    localStorage.setItem(LOCAL_KEY, JSON.stringify(d))
  }
  const now = () => new Date().toISOString()
  return {
    mode: 'local',
    async loadAll() {
      return read()
    },
    async insertTask(t) {
      write((d) => void d.tasks.push(t))
    },
    async updateTask(id, patch) {
      write((d) => {
        d.tasks = d.tasks.map((t) => (t.id === id ? { ...t, ...patch, updated_at: now() } : t))
      })
    },
    async deleteTask(id) {
      write((d) => {
        d.tasks = d.tasks.filter((t) => t.id !== id)
      })
    },
    async insertProject(p) {
      write((d) => void d.projects.push(p))
    },
    async updateProject(id, patch) {
      write((d) => {
        d.projects = d.projects.map((p) => (p.id === id ? { ...p, ...patch, updated_at: now() } : p))
      })
    },
    async deleteProject(id) {
      write((d) => {
        d.projects = d.projects.filter((p) => p.id !== id)
        d.tasks = d.tasks.map((t) => (t.project_id === id ? { ...t, project_id: null } : t))
      })
    },
    subscribe(onChange) {
      const onStorage = (e: StorageEvent) => {
        if (e.key === LOCAL_KEY) onChange({ type: 'reload' })
      }
      window.addEventListener('storage', onStorage)
      return () => window.removeEventListener('storage', onStorage)
    },
  }
}

export const store: DataStore = supabase ? supabaseStore(supabase) : localStore()

export function resetDemo() {
  localStorage.removeItem(LOCAL_KEY)
}
