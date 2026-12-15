import { useState } from 'react'
import { Icon } from '../components/Icon'
import { TaskCard } from '../components/TaskCard'
import { PRIORITIES, STATUSES, type Status, type Task } from '../lib/types'
import { useApp } from '../state'

interface Props {
  onOpen: (t: Task) => void
}

type Sort = 'prazo' | 'prioridade' | 'criacao'

const normalize = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()

export function ListView({ onOpen }: Props) {
  const { activeTasks } = useApp()
  const [query, setQuery] = useState('')
  const [statuses, setStatuses] = useState<Status[]>(['aguardando', 'andamento', 'aprovacao'])
  const [priority, setPriority] = useState(0)
  const [sort, setSort] = useState<Sort>('prazo')

  const q = normalize(query.trim())
  const list = activeTasks
    .filter((t) => statuses.includes(t.status))
    .filter((t) => !priority || t.priority === priority)
    .filter(
      (t) =>
        !q ||
        normalize(`${t.title} ${t.notes} ${t.assignee} ${t.checklist.map((c) => c.text).join(' ')}`).includes(q),
    )
    .sort((a, b) => {
      if (sort === 'prioridade') return a.priority - b.priority || (a.due_date ?? '9').localeCompare(b.due_date ?? '9')
      if (sort === 'criacao') return b.created_at.localeCompare(a.created_at)
      return (a.due_date ?? '9').localeCompare(b.due_date ?? '9') || a.priority - b.priority
    })

  const toggle = (s: Status) =>
    setStatuses((cur) => (cur.includes(s) ? cur.filter((x) => x !== s) : [...cur, s]))

  return (
    <div className="list-view">
      <div className="filters">
        <input
          type="search"
          placeholder="Buscar em título, anotações, responsável…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <div className="row wrap">
          {STATUSES.map((s) => (
            <button key={s.id} className={`chip${statuses.includes(s.id) ? ' on' : ''}`} onClick={() => toggle(s.id)}>
              {s.label}
            </button>
          ))}
        </div>
        <div className="row wrap">
          <select value={priority} onChange={(e) => setPriority(Number(e.target.value))} aria-label="Prioridade">
            <option value={0}>Todas as prioridades</option>
            {PRIORITIES.map((p) => (
              <option key={p.id} value={p.id}>
                Prioridade {p.label.toLowerCase()}
              </option>
            ))}
          </select>
          <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="Ordenar">
            <option value="prazo">Ordenar por prazo</option>
            <option value="prioridade">Ordenar por prioridade</option>
            <option value="criacao">Mais recentes primeiro</option>
          </select>
        </div>
      </div>
      {list.length === 0 ? (
        <div className="empty">
          <Icon name="check" />
          <p>Nada por aqui.</p>
          <span>Nenhuma tarefa com esses filtros.</span>
        </div>
      ) : (
        <>
          <p className="count">{list.length === 1 ? '1 tarefa' : `${list.length} tarefas`}</p>
          <div className="stack">
            {list.map((t) => (
              <TaskCard key={t.id} task={t} onOpen={onOpen} />
            ))}
          </div>
        </>
      )}
    </div>
  )
}
