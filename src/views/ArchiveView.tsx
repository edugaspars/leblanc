import { useState } from 'react'
import { TaskCard } from '../components/TaskCard'
import { formatDateTime } from '../lib/dates'
import type { Task } from '../lib/types'
import { useApp } from '../state'

interface Props {
  onOpen: (t: Task) => void
}

export function ArchiveView({ onOpen }: Props) {
  const { tasks, projectFilter, setStatus } = useApp()
  const [query, setQuery] = useState('')
  const q = query.trim().toLowerCase()

  const list = tasks
    .filter((t) => t.archived_at)
    .filter((t) => projectFilter === 'todos' || (projectFilter === 'sem' ? !t.project_id : t.project_id === projectFilter))
    .filter((t) => !q || `${t.title} ${t.notes} ${t.assignee}`.toLowerCase().includes(q))
    .sort((a, b) => (b.archived_at ?? '').localeCompare(a.archived_at ?? ''))

  return (
    <div className="list-view">
      <p className="hint">
        Tarefas concluídas há mais de 7 dias vêm para cá automaticamente. Nada é apagado: abra para consultar ou
        reabra.
      </p>
      <div className="filters">
        <input type="search" placeholder="Buscar no arquivo…" value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>
      <p className="count">{list.length === 1 ? '1 tarefa arquivada' : `${list.length} tarefas arquivadas`}</p>
      <div className="stack">
        {list.map((t) => (
          <div key={t.id} className="archived-row">
            <TaskCard task={t} onOpen={onOpen} />
            <div className="row">
              <small className="hint">Arquivada em {formatDateTime(t.archived_at!)}</small>
              <button className="btn small" onClick={() => void setStatus(t, 'aguardando')}>
                Reabrir
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
