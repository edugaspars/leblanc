import { formatDue, todayISO } from '../lib/dates'
import { describeRecurrence } from '../lib/recurrence'
import { priorityLabel, statusLabel, type Task } from '../lib/types'
import { useApp } from '../state'

interface Props {
  task: Task
  onOpen: (t: Task) => void
  showStatus?: boolean
  showDue?: boolean
}

export function TaskCard({ task, onOpen, showStatus = true, showDue = true }: Props) {
  const { projectById, setStatus } = useApp()
  const project = task.project_id ? projectById.get(task.project_id) : undefined
  const done = task.status === 'concluida'
  const today = todayISO()
  const overdue = !done && task.due_date !== null && task.due_date < today
  const checkDone = task.checklist.filter((c) => c.done).length

  return (
    <div
      className={`card prio-${task.priority}${done ? ' done' : ''}`}
      style={{ borderLeftColor: project?.color ?? 'var(--border)' }}
      onClick={() => onOpen(task)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => e.key === 'Enter' && onOpen(task)}
    >
      <div className="card-top">
        <input
          type="checkbox"
          className="check"
          checked={done}
          title={done ? 'Voltar para pendente' : 'Concluir'}
          aria-label={done ? 'Voltar para pendente' : 'Concluir'}
          onClick={(e) => e.stopPropagation()}
          onChange={() => void setStatus(task, done ? 'aguardando' : 'concluida')}
        />
        <span className="card-title">{task.title}</span>
      </div>
      <div className="card-meta">
        {showDue && task.due_date && (
          <span className={`tag${overdue ? ' tag-late' : task.due_date === today ? ' tag-today' : ''}`}>
            {formatDue(task.due_date, today)}
          </span>
        )}
        {task.priority === 1 && !done && <span className="tag tag-high">{priorityLabel(1)}</span>}
        {showStatus && task.status !== 'aguardando' && !done && (
          <span className={`tag tag-status-${task.status}`}>{statusLabel(task.status)}</span>
        )}
        {project && (
          <span className="tag tag-project">
            <i style={{ background: project.color }} />
            {project.name}
          </span>
        )}
        {task.assignee && <span className="tag">👤 {task.assignee}</span>}
        {task.checklist.length > 0 && (
          <span className="tag">
            ☑ {checkDone}/{task.checklist.length}
          </span>
        )}
        {task.recurrence && (
          <span className="tag" title={describeRecurrence(task.recurrence)}>
            ↻
          </span>
        )}
        {task.notes && <span className="tag" title="Tem anotações">📝</span>}
      </div>
    </div>
  )
}
