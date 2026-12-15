import { formatDue, todayISO } from '../lib/dates'
import { describeRecurrence } from '../lib/recurrence'
import { statusLabel, type Task } from '../lib/types'
import { useApp } from '../state'
import { Icon } from './Icon'

interface Props {
  task: Task
  onOpen: (t: Task) => void
  showStatus?: boolean
  showDue?: boolean
}

/**
 * Cartão minimalista: título e, abaixo, uma única linha discreta com o essencial.
 * Cor só onde importa: atraso, hoje e prioridade alta.
 */
export function TaskCard({ task, onOpen, showStatus = true, showDue = true }: Props) {
  const { projectById, setStatus } = useApp()
  const project = task.project_id ? projectById.get(task.project_id) : undefined
  const done = task.status === 'concluida'
  const today = todayISO()
  const late = !done && task.due_date !== null && task.due_date < today
  const isToday = !done && task.due_date === today
  const checkDone = task.checklist.filter((c) => c.done).length

  const meta: React.ReactNode[] = []
  if (!done && task.priority === 1) meta.push(<span key="p" className="meta-high">Alta</span>)
  if (showDue && task.due_date)
    meta.push(
      <span key="d" className={late ? 'meta-late' : isToday ? 'meta-today' : ''}>
        {formatDue(task.due_date, today)}
      </span>,
    )
  if (showStatus && !done && (task.status === 'andamento' || task.status === 'aprovacao'))
    meta.push(<span key="s">{statusLabel(task.status)}</span>)
  if (project)
    meta.push(
      <span key="pr" className="meta-project">
        <i style={{ background: project.color }} />
        {project.name}
      </span>,
    )
  if (task.checklist.length) meta.push(<span key="c">{`${checkDone}/${task.checklist.length}`}</span>)
  if (task.recurrence)
    meta.push(
      <span key="r" className="meta-icon" title={describeRecurrence(task.recurrence)}>
        <Icon name="repeat" size={12} />
      </span>,
    )

  return (
    <div
      className={`card${done ? ' done' : ''}`}
      onClick={() => onOpen(task)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => e.key === 'Enter' && onOpen(task)}
    >
      <input
        type="checkbox"
        className="check"
        checked={done}
        title={done ? 'Voltar para pendente' : 'Concluir'}
        aria-label={done ? 'Voltar para pendente' : 'Concluir'}
        onClick={(e) => e.stopPropagation()}
        onChange={() => void setStatus(task, done ? 'aguardando' : 'concluida')}
      />
      <div className="card-body">
        <span className="card-title">{task.title}</span>
        {meta.length > 0 && (
          <span className="card-meta">
            {meta.map((m, i) => (
              <span key={i} className="meta-item">
                {m}
              </span>
            ))}
          </span>
        )}
      </div>
    </div>
  )
}
