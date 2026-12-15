import { useEffect, useRef, useState } from 'react'
import { Icon } from '../components/Icon'
import { TaskCard } from '../components/TaskCard'
import { addDays, parseISO, startOfWeek, todayISO, WEEKDAY_SHORT, weekdayOf } from '../lib/dates'
import type { Task } from '../lib/types'
import { useApp } from '../state'

interface Props {
  onOpen: (t: Task) => void
  onNew: (fields?: Partial<Task>) => void
}

const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']

const byPriority = (a: Task, b: Task) =>
  Number(a.status === 'concluida') - Number(b.status === 'concluida') || a.priority - b.priority

function weekTitle(start: string, end: string) {
  const a = parseISO(start)
  const b = parseISO(end)
  return a.getMonth() === b.getMonth()
    ? `${a.getDate()} – ${b.getDate()} ${MONTHS[b.getMonth()]}`
    : `${a.getDate()} ${MONTHS[a.getMonth()]} – ${b.getDate()} ${MONTHS[b.getMonth()]}`
}

export function WeekView({ onOpen, onNew }: Props) {
  const { activeTasks, calendarTasks } = useApp()
  const today = todayISO()
  const [weekStart, setWeekStart] = useState(() => startOfWeek(today))
  const todayRef = useRef<HTMLElement>(null)
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i))
  const thisWeek = weekStart === startOfWeek(today)

  const open = activeTasks.filter((t) => t.status !== 'concluida')
  const late = open.filter((t) => t.due_date && t.due_date < today).sort((a, b) => a.due_date!.localeCompare(b.due_date!))
  const noDue = open.filter((t) => !t.due_date).sort(byPriority)

  const summary = [
    { n: late.length, label: late.length === 1 ? 'atrasada' : 'atrasadas', cls: 'sum-late' },
    { n: open.filter((t) => t.due_date === today).length, label: 'para hoje', cls: 'sum-today' },
    { n: open.filter((t) => t.status === 'andamento').length, label: 'em andamento', cls: '' },
    { n: open.filter((t) => t.status === 'aprovacao').length, label: 'aguardando aprovação', cls: '' },
  ].filter((s) => s.n > 0)

  // no celular (dias empilhados), rola até hoje ao abrir
  useEffect(() => {
    if (window.matchMedia('(max-width: 640px)').matches) {
      todayRef.current?.scrollIntoView({ block: 'start' })
      window.scrollBy(0, -80)
    }
  }, [])

  return (
    <div className="week">
      <div className="page-head">
        <div>
          <h1>{thisWeek ? 'Esta semana' : weekTitle(days[0], days[6])}</h1>
          <p className="summary">
            {summary.length === 0
              ? 'Nada pendente para agora.'
              : summary.map((s, i) => (
                  <span key={s.label}>
                    {i > 0 && ' · '}
                    <b className={s.cls}>{s.n}</b> {s.label}
                  </span>
                ))}
          </p>
        </div>
        <div className="week-nav">
          <button className="icon-btn frost round" onClick={() => setWeekStart(addDays(weekStart, -7))} aria-label="Semana anterior">
            <Icon name="left" />
          </button>
          {!thisWeek && (
            <button className="btn frost" onClick={() => setWeekStart(startOfWeek(today))}>
              Hoje
            </button>
          )}
          <button className="icon-btn frost round" onClick={() => setWeekStart(addDays(weekStart, 7))} aria-label="Próxima semana">
            <Icon name="right" />
          </button>
        </div>
      </div>

      <div className="week-layout">
        {(late.length > 0 || noDue.length > 0) && (
          <aside className="week-side">
            {late.length > 0 && (
              <section className="day">
                <h3 className="day-head">
                  <span className="day-name sum-late">Atrasadas</span>
                </h3>
                {late.map((t) => (
                  <TaskCard key={t.id} task={t} onOpen={onOpen} />
                ))}
              </section>
            )}
            {noDue.length > 0 && (
              <section className="day">
                <h3 className="day-head">
                  <span className="day-name">Sem prazo</span>
                </h3>
                {noDue.map((t) => (
                  <TaskCard key={t.id} task={t} onOpen={onOpen} />
                ))}
              </section>
            )}
          </aside>
        )}

        <div className="week-grid">
          {days.map((d) => {
            // atrasadas em aberto ficam só em "Atrasadas"
            const list = calendarTasks
              .filter((t) => t.due_date === d && !(d < today && t.status !== 'concluida'))
              .sort(byPriority)
            const isToday = d === today
            return (
              <section
                key={d}
                ref={isToday ? todayRef : undefined}
                className={`day${isToday ? ' today' : ''}${d < today ? ' past' : ''}${list.length ? '' : ' empty-day'}`}
              >
                <h3 className="day-head">
                  <span className="day-name">{WEEKDAY_SHORT[weekdayOf(d)]}</span>
                  <span className="day-num">{parseISO(d).getDate()}</span>
                  <button className="add-btn" title="Nova tarefa neste dia" onClick={() => onNew({ due_date: d })}>
                    <Icon name="plus" size={16} />
                  </button>
                </h3>
                {list.map((t) => (
                  <TaskCard key={t.id} task={t} onOpen={onOpen} showDue={false} showStatus={false} />
                ))}
              </section>
            )
          })}
        </div>
      </div>
    </div>
  )
}
