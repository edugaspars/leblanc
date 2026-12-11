import type { DragEvent } from 'react'
import { TaskCard } from '../components/TaskCard'
import { STATUSES, type Status, type Task } from '../lib/types'
import { useApp } from '../state'

interface Props {
  onOpen: (t: Task) => void
  onNew: (fields?: Partial<Task>) => void
}

export function StatusView({ onOpen, onNew }: Props) {
  const { activeTasks, setStatus } = useApp()

  const onDrop = (e: DragEvent, status: Status) => {
    e.preventDefault()
    const task = activeTasks.find((t) => t.id === e.dataTransfer.getData('text/plain'))
    if (task) void setStatus(task, status)
  }

  return (
    <div className="status-board">
      {STATUSES.map((s) => {
        const list = activeTasks
          .filter((t) => t.status === s.id)
          .sort((a, b) => a.priority - b.priority || (a.due_date ?? '9').localeCompare(b.due_date ?? '9'))
        return (
          <section
            key={s.id}
            className={`column col-${s.id}`}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => onDrop(e, s.id)}
          >
            <h3>
              <span>
                {s.label} <small>{list.length}</small>
              </span>
              {s.id !== 'concluida' && (
                <button className="icon-btn" title="Nova tarefa" onClick={() => onNew({ status: s.id })}>
                  +
                </button>
              )}
            </h3>
            {list.map((t) => (
              <div key={t.id} draggable onDragStart={(e) => e.dataTransfer.setData('text/plain', t.id)}>
                <TaskCard task={t} onOpen={onOpen} showStatus={false} />
                <select
                  className="move"
                  value={t.status}
                  aria-label="Mudar status"
                  onChange={(e) => void setStatus(t, e.target.value as Status)}
                >
                  {STATUSES.map((x) => (
                    <option key={x.id} value={x.id}>
                      → {x.label}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </section>
        )
      })}
    </div>
  )
}
