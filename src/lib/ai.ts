// Ponte com o Claude (ou outra IA) sem servidor e sem chave de API:
// 1. o app copia um pedido com as tarefas atuais e as regras do formato;
// 2. a IA responde com um link "…/leblanc/#ia=<mudanças>" (e o mesmo JSON em texto);
// 3. ao abrir o link (ou colar o texto), o app mostra uma prévia e só grava o que for confirmado.
// O trecho depois de # nunca sai do navegador: não vai para o GitHub nem para nenhum servidor.

import { formatDue } from './dates'
import { describeRecurrence } from './recurrence'
import {
  newTask,
  priorityLabel,
  statusLabel,
  uid,
  type ChecklistItem,
  type Priority,
  type Project,
  type Recurrence,
  type Status,
  type Task,
} from './types'

export const HASH_KEY = 'ia'
const PENDING_KEY = 'ia-pendente'

/** Referência curta de uma tarefa (começo do id) para a IA citar. */
export const refOf = (t: Task) => t.id.replace(/-/g, '').slice(0, 8)

const PRIORITY_IN: Record<string, Priority> = { alta: 1, media: 2, média: 2, baixa: 3, '1': 1, '2': 2, '3': 3 }
const PRIORITY_OUT: Record<Priority, string> = { 1: 'alta', 2: 'media', 3: 'baixa' }
const STATUS_IDS: Status[] = ['aguardando', 'andamento', 'aprovacao', 'concluida']

const norm = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim()
    .toLowerCase()

// ------------------------------------------------------------------ pedido

function exportTask(t: Task, projectById: Map<string, Project>) {
  const o: Record<string, unknown> = { ref: refOf(t), titulo: t.title, status: t.status }
  o.prioridade = PRIORITY_OUT[t.priority]
  if (t.due_date) o.prazo = t.due_date
  const p = t.project_id ? projectById.get(t.project_id) : undefined
  if (p) o.projeto = p.name
  if (t.assignee) o.responsavel = t.assignee
  if (t.notes) o.notas = t.notes.length > 400 ? `${t.notes.slice(0, 400)}…` : t.notes
  if (t.checklist.length) o.subtarefas = t.checklist.map((c) => ({ texto: c.text, feita: c.done }))
  if (t.recurrence) o.repetir = t.recurrence
  return o
}

export function buildPrompt(tasks: Task[], projects: Project[], appUrl: string, today: string): string {
  const projectById = new Map(projects.map((p) => [p.id, p]))
  const lines = tasks.map((t) => JSON.stringify(exportTask(t, projectById)))
  return `Você vai me ajudar a organizar as tarefas do meu app de tarefas (Leblanc). Hoje é ${today}.

COMO RESPONDER
A cada pedido meu, responda com:
1. Um resumo curto do que vai mudar.
2. Um link clicável em Markdown: [Aplicar no Leblanc](${appUrl}#${HASH_KEY}=DADOS), em que DADOS é o JSON das mudanças codificado com encodeURIComponent (sem espaços, aspas ou chaves soltas). Se puder executar código, gere o link com código para não errar a codificação.
3. Logo abaixo, o mesmo JSON (sem codificar) num bloco de código, para eu colar no app se o link não abrir.
Eu reviso tudo no app antes de salvar. Se eu pedir mais coisas depois, considere que as mudanças anteriores já foram aplicadas.

FORMATO DO JSON
{"leblanc":1,"mudancas":[ ... ]}
Cada mudança é um objeto com "acao":
- {"acao":"criar","titulo":"…", …campos}
- {"acao":"editar","ref":"<ref da tarefa>", …só os campos que mudam}
- {"acao":"excluir","ref":"<ref da tarefa>"}  (só se eu pedir para excluir; para finalizar use status "concluida")
Campos:
- titulo: texto
- status: "aguardando" (aguardando início), "andamento" (em andamento), "aprovacao" (aguardando aprovação), "concluida"
- prioridade: "alta", "media" ou "baixa"
- prazo: "AAAA-MM-DD" ou null para tirar o prazo
- projeto: nome do projeto (se não existir, é criado) ou null para ficar sem projeto
- responsavel: texto
- notas: texto livre
- subtarefas: lista que SUBSTITUI a atual: [{"texto":"…","feita":false}, …]
- repetir: null (não repete) ou um objeto:
  {"freq":"daily"|"weekly"|"monthly"|"yearly","interval":1, …}
  semanal: "weekdays":[1,3] (0=domingo … 6=sábado)
  mensal no dia X: "monthMode":"day","monthday":30 (meses curtos usam o último dia)
  mensal no último dia: "monthMode":"lastDay"
  mensal no N-ésimo dia útil: "monthMode":"businessDay","nth":5 (nth -1 = último dia útil; considera feriados nacionais)
  mensal na N-ésima segunda-feira etc.: "monthMode":"weekday","nth":2,"weekday":1 (nth -1 = a última)
  anual: "monthday":15,"month":0 (0=janeiro … 11=dezembro)
  Uma tarefa que repete deve ter prazo na próxima ocorrência.

MEUS PROJETOS
${projects.length ? projects.map((p) => `- ${p.name}`).join('\n') : '(nenhum)'}

MINHAS TAREFAS ATUAIS (uma por linha)
${lines.length ? lines.join('\n') : '(nenhuma)'}

Responda "Pronto" e espere meu primeiro pedido.`
}

// ------------------------------------------------------------------ leitura

export interface Payload {
  mudancas: Record<string, unknown>[]
}

function safeDecode(s: string): string {
  try {
    return decodeURIComponent(s)
  } catch {
    try {
      return decodeURIComponent(s.replace(/%(?![0-9a-fA-F]{2})/g, '%25'))
    } catch {
      return s
    }
  }
}

/** Aceita o link inteiro, só o trecho "#ia=…", ou o JSON (com ou sem bloco de código). */
export function parsePayload(input: string): Payload {
  let text = input.trim()
  const at = text.search(new RegExp(`[#&?]${HASH_KEY}=`))
  if (at !== -1) {
    const rest = text.slice(at + HASH_KEY.length + 2)
    // JSON cru vai até o fim; codificado termina no primeiro espaço
    text = safeDecode(rest.startsWith('{') || rest.startsWith('[') ? rest : rest.split(/\s/)[0])
  }
  else if (text.startsWith('%7B') || text.startsWith('%5B')) text = safeDecode(text)
  const start = text.search(/[[{]/)
  const end = Math.max(text.lastIndexOf('}'), text.lastIndexOf(']'))
  if (start === -1 || end <= start) throw new Error('Não encontrei as mudanças nesse texto.')
  let data: unknown
  try {
    data = JSON.parse(text.slice(start, end + 1))
  } catch {
    throw new Error('O texto está incompleto ou com erro. Copie de novo o bloco de código da resposta do Claude.')
  }
  const list = Array.isArray(data)
    ? data
    : data && typeof data === 'object'
      ? ((data as Record<string, unknown>).mudancas ?? (data as Record<string, unknown>).changes)
      : null
  if (!Array.isArray(list)) throw new Error('Não encontrei a lista "mudancas".')
  return { mudancas: list.filter((x): x is Record<string, unknown> => !!x && typeof x === 'object') }
}

// ------------------------------------------------------------------ prévia

export interface Change {
  key: string
  kind: 'criar' | 'editar' | 'excluir'
  title: string
  /** Descrição curta, uma linha por campo. */
  lines: string[]
  /** Tarefa como ficará (criar/editar). project_id pode ser "novo:<nome>". */
  after?: Task
  before?: Task
  newProjects: string[]
}

export interface Plan {
  changes: Change[]
  problems: string[]
}

const isISODate = (v: unknown): v is string =>
  typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(new Date(`${v}T12:00:00`).getTime())

const int = (v: unknown) => (typeof v === 'number' && Number.isInteger(v) ? v : typeof v === 'string' && /^-?\d+$/.test(v) ? Number(v) : undefined)

export function sanitizeRecurrence(v: unknown): Recurrence | null | undefined {
  if (v === null || v === false) return null
  if (!v || typeof v !== 'object') return undefined
  const o = v as Record<string, unknown>
  const freq = o.freq
  if (freq !== 'daily' && freq !== 'weekly' && freq !== 'monthly' && freq !== 'yearly') return undefined
  const r: Recurrence = { freq, interval: Math.max(1, Math.min(99, int(o.interval) ?? 1)) }
  if (freq === 'weekly') {
    const days = Array.isArray(o.weekdays) ? o.weekdays.map(int).filter((d): d is number => d !== undefined && d >= 0 && d <= 6) : []
    if (days.length) r.weekdays = [...new Set(days)].sort()
  }
  if (freq === 'monthly') {
    const mode = o.monthMode
    r.monthMode = mode === 'lastDay' || mode === 'businessDay' || mode === 'weekday' ? mode : 'day'
    const nth = int(o.nth)
    if (r.monthMode === 'day') {
      const d = int(o.monthday)
      if (d === undefined || d < 1 || d > 31) return undefined
      r.monthday = d
    }
    if (r.monthMode === 'businessDay' || r.monthMode === 'weekday') {
      if (nth === undefined || nth === 0 || nth < -1 || nth > (r.monthMode === 'weekday' ? 5 : 23)) return undefined
      r.nth = nth
    }
    if (r.monthMode === 'weekday') {
      const wd = int(o.weekday)
      if (wd === undefined || wd < 0 || wd > 6) return undefined
      r.weekday = wd
    }
  }
  if (freq === 'yearly') {
    const d = int(o.monthday)
    const mo = int(o.month)
    if (d === undefined || d < 1 || d > 31 || mo === undefined || mo < 0 || mo > 11) return undefined
    r.monthday = d
    r.month = mo
  }
  return r
}

function sanitizeChecklist(v: unknown, current: ChecklistItem[]): ChecklistItem[] | undefined {
  if (!Array.isArray(v)) return undefined
  const out: ChecklistItem[] = []
  for (const item of v) {
    const text = typeof item === 'string' ? item : item && typeof item === 'object' ? (item as Record<string, unknown>).texto ?? (item as Record<string, unknown>).text : null
    if (typeof text !== 'string' || !text.trim()) continue
    const old = current.find((c) => norm(c.text) === norm(text))
    const doneRaw = item && typeof item === 'object' ? ((item as Record<string, unknown>).feita ?? (item as Record<string, unknown>).done) : undefined
    out.push({ id: old?.id ?? uid(), text: text.trim(), done: typeof doneRaw === 'boolean' ? doneRaw : (old?.done ?? false) })
  }
  return out
}

const NEW_PROJECT = 'novo:'

function describeDue(d: string | null) {
  return d ? formatDue(d) : 'sem prazo'
}

export function planChanges(payload: Payload, tasks: Task[], projects: Project[]): Plan {
  const problems: string[] = []
  const changes: Change[] = []
  const byRef = new Map<string, Task[]>()
  for (const t of tasks) {
    const r = refOf(t)
    byRef.set(r, [...(byRef.get(r) ?? []), t])
  }
  const projectByName = new Map(projects.map((p) => [norm(p.name), p]))
  const projectName = (id: string | null) =>
    !id ? 'sem projeto' : id.startsWith(NEW_PROJECT) ? id.slice(NEW_PROJECT.length) : (projects.find((p) => p.id === id)?.name ?? 'sem projeto')
  // a mesma tarefa citada duas vezes: as edições se acumulam
  const edited = new Map<string, Change>()

  const findTask = (ref: unknown): Task | undefined => {
    if (typeof ref !== 'string' || !ref.trim()) return undefined
    const key = ref.replace(/-/g, '').trim().toLowerCase()
    const exact = byRef.get(key.slice(0, 8))
    if (exact?.length === 1) return exact[0]
    return tasks.find((t) => t.id === ref)
  }

  payload.mudancas.forEach((m, i) => {
    const acao = norm(String(m.acao ?? m.action ?? (m.ref ? 'editar' : 'criar')))
    const label = `Mudança ${i + 1}`

    if (acao === 'excluir' || acao === 'apagar' || acao === 'delete') {
      const t = findTask(m.ref)
      if (!t) return problems.push(`${label}: não achei a tarefa "${String(m.ref ?? '')}" para excluir.`)
      const prev = edited.get(t.id)
      if (prev) changes.splice(changes.indexOf(prev), 1)
      edited.delete(t.id)
      changes.push({ key: `x-${t.id}`, kind: 'excluir', title: t.title, lines: ['Será excluída'], before: t, newProjects: [] })
      return
    }

    const isNew = acao === 'criar' || acao === 'nova' || acao === 'create'
    let before: Task | undefined
    let base: Task
    if (isNew) {
      base = newTask()
    } else if (acao === 'editar' || acao === 'concluir' || acao === 'reabrir' || acao === 'update') {
      before = findTask(m.ref)
      if (!before) return problems.push(`${label}: não achei a tarefa "${String(m.ref ?? '')}".`)
      base = edited.get(before.id)?.after ?? before
      if (acao === 'concluir') m = { ...m, status: 'concluida' }
      if (acao === 'reabrir') m = { ...m, status: 'aguardando' }
    } else {
      return problems.push(`${label}: ação "${String(m.acao)}" desconhecida.`)
    }

    const next: Task = { ...base }
    const newProjects: string[] = []

    if (typeof m.titulo === 'string' && m.titulo.trim()) next.title = m.titulo.trim()
    if (typeof m.notas === 'string') next.notes = m.notas
    if (typeof m.responsavel === 'string') next.assignee = m.responsavel.trim()
    if ('prazo' in m) {
      if (m.prazo === null || m.prazo === '') next.due_date = null
      else if (isISODate(m.prazo)) next.due_date = m.prazo
      else problems.push(`${label}: prazo "${String(m.prazo)}" inválido (use AAAA-MM-DD); ignorei.`)
    }
    if ('prioridade' in m) {
      const p = PRIORITY_IN[norm(String(m.prioridade))]
      if (p) next.priority = p
      else problems.push(`${label}: prioridade "${String(m.prioridade)}" inválida; ignorei.`)
    }
    if ('status' in m) {
      const s = norm(String(m.status)) as Status
      if (STATUS_IDS.includes(s)) next.status = s
      else problems.push(`${label}: status "${String(m.status)}" inválido; ignorei.`)
    }
    if ('projeto' in m) {
      if (m.projeto === null || m.projeto === '') next.project_id = null
      else if (typeof m.projeto === 'string') {
        const found = projectByName.get(norm(m.projeto))
        if (found) next.project_id = found.id
        else {
          next.project_id = NEW_PROJECT + m.projeto.trim()
          newProjects.push(m.projeto.trim())
        }
      }
    }
    if ('subtarefas' in m) {
      const list = sanitizeChecklist(m.subtarefas, base.checklist)
      if (list) next.checklist = list
    }
    if ('repetir' in m) {
      const r = sanitizeRecurrence(m.repetir)
      if (r === undefined) problems.push(`${label}: regra de repetição não entendida; ignorei.`)
      else next.recurrence = r
    }

    if (isNew) {
      if (!next.title) return problems.push(`${label}: tarefa nova sem título; ignorei.`)
      const lines = [
        [
          priorityLabel(next.priority),
          describeDue(next.due_date),
          projectName(next.project_id),
          next.status !== 'aguardando' ? statusLabel(next.status) : '',
          next.assignee,
        ]
          .filter(Boolean)
          .join(' · '),
      ]
      if (next.checklist.length) lines.push(`${next.checklist.length} subtarefa(s)`)
      if (next.recurrence) lines.push(describeRecurrence(next.recurrence))
      if (next.notes) lines.push(next.notes.length > 80 ? `${next.notes.slice(0, 80)}…` : next.notes)
      changes.push({ key: `n-${i}`, kind: 'criar', title: next.title, lines, after: next, newProjects })
      return
    }

    const orig = before!
    const lines: string[] = []
    if (next.title !== orig.title) lines.push(`Título: ${next.title}`)
    if (next.status !== orig.status) lines.push(`Status: ${statusLabel(orig.status)} → ${statusLabel(next.status)}`)
    if (next.priority !== orig.priority) lines.push(`Prioridade: ${priorityLabel(orig.priority)} → ${priorityLabel(next.priority)}`)
    if (next.due_date !== orig.due_date) lines.push(`Prazo: ${describeDue(orig.due_date)} → ${describeDue(next.due_date)}`)
    if (next.project_id !== orig.project_id)
      lines.push(`Projeto: ${projectName(orig.project_id)} → ${projectName(next.project_id)}`)
    if (next.assignee !== orig.assignee) lines.push(`Responsável: ${orig.assignee || '—'} → ${next.assignee || '—'}`)
    if (next.notes !== orig.notes) lines.push('Anotações alteradas')
    if (JSON.stringify(next.checklist) !== JSON.stringify(orig.checklist)) {
      const done = next.checklist.filter((c) => c.done).length
      lines.push(`Subtarefas: ${done}/${next.checklist.length}`)
    }
    if (JSON.stringify(next.recurrence) !== JSON.stringify(orig.recurrence))
      lines.push(`Repetir: ${next.recurrence ? describeRecurrence(next.recurrence) : 'não repete'}`)

    const prev = edited.get(orig.id)
    if (!lines.length) {
      if (prev) changes.splice(changes.indexOf(prev), 1)
      edited.delete(orig.id)
      return
    }
    const change: Change = {
      key: `e-${orig.id}`,
      kind: 'editar',
      title: orig.title,
      lines,
      before: orig,
      after: next,
      newProjects: [...(prev?.newProjects ?? []), ...newProjects],
    }
    if (prev) changes[changes.indexOf(prev)] = change
    else changes.push(change)
    edited.set(orig.id, change)
  })

  return { changes, problems }
}

export const isNewProjectRef = (id: string | null): id is string => !!id && id.startsWith(NEW_PROJECT)
export const newProjectName = (id: string) => id.slice(NEW_PROJECT.length)

// ------------------------------------------------------------------ link pendente

/** Guarda as mudanças que chegaram pelo link (sobrevive ao login) e limpa o endereço. */
export function captureLinkPayload(): void {
  const h = location.hash
  if (!h.startsWith(`#${HASH_KEY}=`)) return
  sessionStorage.setItem(PENDING_KEY, h)
  history.replaceState(null, '', location.pathname + location.search)
}

export function takePendingPayload(): string | null {
  const v = sessionStorage.getItem(PENDING_KEY)
  if (v) sessionStorage.removeItem(PENDING_KEY)
  return v
}
