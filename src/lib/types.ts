export type Status = 'aguardando' | 'andamento' | 'aprovacao' | 'concluida'

export const STATUSES: { id: Status; label: string }[] = [
  { id: 'aguardando', label: 'Aguardando início' },
  { id: 'andamento', label: 'Em andamento' },
  { id: 'aprovacao', label: 'Aguardando aprovação' },
  { id: 'concluida', label: 'Concluída' },
]

export const statusLabel = (s: Status) => STATUSES.find((x) => x.id === s)?.label ?? s

export type Priority = 1 | 2 | 3

export const PRIORITIES: { id: Priority; label: string }[] = [
  { id: 1, label: 'Alta' },
  { id: 2, label: 'Média' },
  { id: 3, label: 'Baixa' },
]

export const priorityLabel = (p: Priority) => PRIORITIES.find((x) => x.id === p)?.label ?? ''

export interface ChecklistItem {
  id: string
  text: string
  done: boolean
}

/**
 * Como a data cai dentro do mês (mensal):
 * - day: no dia `monthday` (limitado ao fim do mês)
 * - lastDay: no último dia do mês
 * - businessDay: no `nth`-ésimo dia útil (nth = -1: último dia útil)
 * - weekday: na `nth`-ésima ocorrência de `weekday` (nth = -1: a última)
 */
export type MonthMode = 'day' | 'lastDay' | 'businessDay' | 'weekday'

export interface Recurrence {
  freq: 'daily' | 'weekly' | 'monthly' | 'yearly'
  /** a cada N dias / semanas / meses / anos */
  interval: number
  /** semanal: dias da semana (0 = domingo … 6 = sábado) */
  weekdays?: number[]
  /** mensal: regra dentro do mês (padrão: day) */
  monthMode?: MonthMode
  /** mensal (day) e anual: dia do mês */
  monthday?: number
  /** mensal (businessDay, weekday): 1, 2, 3… ou -1 para "último" */
  nth?: number
  /** mensal (weekday): dia da semana (0 = domingo … 6 = sábado) */
  weekday?: number
  /** anual: mês (0 = janeiro … 11 = dezembro) */
  month?: number
}

export interface Project {
  id: string
  name: string
  color: string
  show_in_presentation: boolean
  position: number
  created_at: string
  updated_at: string
}

export interface Task {
  id: string
  project_id: string | null
  title: string
  notes: string
  assignee: string
  /** AAAA-MM-DD */
  due_date: string | null
  priority: Priority
  status: Status
  checklist: ChecklistItem[]
  recurrence: Recurrence | null
  completed_at: string | null
  archived_at: string | null
  created_at: string
  updated_at: string
}

export type TaskPatch = Partial<Omit<Task, 'id' | 'created_at'>>
export type ProjectPatch = Partial<Omit<Project, 'id' | 'created_at'>>

export const uid = () => crypto.randomUUID()

export function newTask(fields: Partial<Task> = {}): Task {
  const now = new Date().toISOString()
  return {
    id: uid(),
    project_id: null,
    title: '',
    notes: '',
    assignee: '',
    due_date: null,
    priority: 2,
    status: 'aguardando',
    checklist: [],
    recurrence: null,
    completed_at: null,
    archived_at: null,
    created_at: now,
    updated_at: now,
    ...fields,
  }
}

export function newProject(fields: Partial<Project> = {}): Project {
  const now = new Date().toISOString()
  return {
    id: uid(),
    name: '',
    color: '#6366f1',
    show_in_presentation: false,
    position: 0,
    created_at: now,
    updated_at: now,
    ...fields,
  }
}
