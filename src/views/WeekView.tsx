import { useEffect, useRef, useState } from 'react'
import { TaskCard } from '../components/TaskCard'
import { addDays, formatShort, startOfWeek, todayISO, WEEKDAY_SHORT, weekdayOf } from '../lib/dates'
import type { Task } from '../lib/types'
import { useApp } from '../state'

interface Props {
  onOpen: (t: Task) => void
  onNew: (fields?: Partial<Task>) => void
}

const byPriority = (a: Task, b: Task) =>
  Number(a.status === 'concluida') - Number(b.status === 'concluida') || a.priority - b.priority

export function WeekView({ onOpen, onNew }: Props) {
  const { activeTasks } = useApp()
  const today = todayISO()
  const [weekStart, setWeekStart] = useState(() => startOfWeek(today))
  const todayRef = useRef<HTMLElement>(null)
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i))

  const open = activeTasks.filter((t) => t.status !== 'concluida')
  const late = open.filter((t) => t.due_date && t.due_date < today).sort((a, b) => a.due_date!.localeCompare(b.due_date!))
  const noDue = open.filter((t) => !t.due_date).sort(byPriority)
  const counts = {
    late: late.length,
    today: open.filter((t) => t.due_date === today).length,
    doing: open.filter((t) => t.status === 'andamento').length,
    approval: open.filter((t) => t.status === 'aprovacao').length,
  }

  // no celular (dias empilhados), rola até hoje ao abrir
  useEffect(() => {
    if (window.matchMedia('(max-width: 640px)').matches) {
      todayRef.current?.scrollIntoView({ block: 'start' })
      window.scrollBy(0, -120)
    }
  }, [])

  return (
    <div className="week">
      <div className="summary">
        <Stat label="Atrasadas" value={counts.late} tone={counts.late ? 'late' : undefined} />
        <Stat label="Para hoje" value={counts.today} tone={counts.today ? 'today' : undefined} />
        <Stat label="Em andamento" value={counts.doing} />
        <Stat label="Aguardando aprovação" value={counts.approval} />
      </div>

      <div className="week-nav">
        <button className="btn" onClick={() => setWeekStart(addDays(weekStart, -7))} aria-label="Semana anterior">
          ‹
        </button>
        <button className="btn" onClick={() => setWeekStart(startOfWeek(today))}>
          Esta semana
        </button>
        <button className="btn" onClick={() => setWeekStart(addDays(weekStart, 7))} aria-label="Próxima semana">
          ›
        </button>
        <strong>
          {formatShort(days[0])} – {formatShort(days[6])}
        </strong>
      </div>

      <div className="week-layout">
        {(late.length > 0 || noDue.length > 0) && (
          <aside className="week-side">
            {late.length > 0 && (
              <section className="day late">
                <h3>Atrasadas</h3>
                {late.map((t) => (
                  <TaskCard key={t.id} task={t} onOpen={onOpen} />
                ))}
              </section>
            )}
            {noDue.length > 0 && (
              <section className="day">
                <h3>Sem prazo</h3>
                {noDue.map((t) => (
                  <TaskCard key={t.id} task={t} onOpen={onOpen} />
                ))}
              </section>
            )}
          </aside>
        )}

        <div className="week-grid">
          {days.map((d) => {
            // atrasadas em aberto ficam só na coluna "Atrasadas"
            const list = activeTasks
              .filter((t) => t.due_date === d && !(d < today && t.status !== 'concluida'))
              .sort(byPriority)
            const isToday = d === today
            return (
              <section key={d} ref={isToday ? todayRef : undefined} className={`day${isToday ? ' today' : ''}${d < today ? ' past' : ''}`}>
                <h3>
                  <span>
                    {capitalize(WEEKDAY_SHORT[weekdayOf(d)])} <small>{formatShort(d)}</small>
                    {isToday && <em> hoje</em>}
                  </span>
                  <button className="icon-btn" title="Nova tarefa neste dia" onClick={() => onNew({ due_date: d })}>
                    +
                  </button>
                </h3>
                {list.map((t) => (
                  <TaskCard key={t.id} task={t} onOpen={onOpen} showDue={false} />
                ))}
                {list.length === 0 && <p className="empty">—</p>}
              </section>
            )
          })}
        </div>
      </div>
    </div>
  )
}

function Stat({ label, value, tone }: { label: string; value: number; tone?: 'late' | 'today' }) {
  return (
    <div className={`stat${tone ? ` stat-${tone}` : ''}`}>
      <b>{value}</b>
      <span>{label}</span>
    </div>
  )
}

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
