import { useState } from 'react'
import { Icon } from '../components/Icon'
import { TaskCard } from '../components/TaskCard'
import { addDays, parseISO, startOfWeek, toISO, todayISO } from '../lib/dates'
import { isHoliday } from '../lib/holidays'
import type { Task } from '../lib/types'
import { useApp } from '../state'

interface Props {
  onOpen: (t: Task) => void
  onNew: (fields?: Partial<Task>) => void
}

const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
const HEAD = ['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom']
const NO_PROJECT = '#8e8e93'
const MAX_DOTS = 4

const byPriority = (a: Task, b: Task) =>
  Number(a.status === 'concluida') - Number(b.status === 'concluida') || a.priority - b.priority

/** Calendário do mês: bolinhas coloridas por projeto e, embaixo, as tarefas do dia escolhido. */
export function MonthView({ onOpen, onNew }: Props) {
  const { calendarTasks, projectById } = useApp()
  const today = todayISO()
  const [month, setMonth] = useState(() => today.slice(0, 7))
  const [selected, setSelected] = useState(today)

  const first = `${month}-01`
  const gridStart = startOfWeek(first)
  const daysInGrid = Math.ceil(((parseISO(first).getDay() + 6) % 7 + new Date(parseISO(first).getFullYear(), parseISO(first).getMonth() + 1, 0).getDate()) / 7) * 7
  const days = Array.from({ length: daysInGrid }, (_, i) => addDays(gridStart, i))

  const byDay = new Map<string, Task[]>()
  for (const t of calendarTasks) {
    if (!t.due_date) continue
    const list = byDay.get(t.due_date)
    if (list) list.push(t)
    else byDay.set(t.due_date, [t])
  }

  const shift = (n: number) => {
    const d = parseISO(first)
    d.setMonth(d.getMonth() + n)
    const key = toISO(d).slice(0, 7)
    setMonth(key)
    setSelected(key === today.slice(0, 7) ? today : `${key}-01`)
  }
  const goToday = () => {
    setMonth(today.slice(0, 7))
    setSelected(today)
  }

  const title = `${MONTHS[parseISO(first).getMonth()]} ${parseISO(first).getFullYear()}`
  const dayTasks = (byDay.get(selected) ?? []).slice().sort(byPriority)
  const selDate = parseISO(selected)

  return (
    <div className="month">
      <div className="page-head">
        <div>
          <h1 className="month-title">{title}</h1>
        </div>
        <div className="week-nav">
          <button className="icon-btn frost round" onClick={() => shift(-1)} aria-label="Mês anterior">
            <Icon name="left" />
          </button>
          {month !== today.slice(0, 7) && (
            <button className="btn frost" onClick={goToday}>
              Hoje
            </button>
          )}
          <button className="icon-btn frost round" onClick={() => shift(1)} aria-label="Próximo mês">
            <Icon name="right" />
          </button>
        </div>
      </div>

      <div className="cal">
        {HEAD.map((h) => (
          <div key={h} className="cal-head">
            {h}
          </div>
        ))}
        {days.map((d) => {
          const list = byDay.get(d) ?? []
          const open = list.filter((t) => t.status !== 'concluida')
          const shown = list.slice().sort(byPriority).slice(0, MAX_DOTS)
          const late = d < today && open.length > 0
          const cls = [
            'cal-day',
            d.slice(0, 7) !== month ? 'other' : '',
            d === today ? 'today' : '',
            d === selected ? 'sel' : '',
            isHoliday(d) ? 'holiday' : '',
            late ? 'late' : '',
          ]
            .filter(Boolean)
            .join(' ')
          return (
            <button key={d} className={cls} onClick={() => setSelected(d)} aria-label={`${parseISO(d).getDate()} de ${MONTHS[parseISO(d).getMonth()]}, ${list.length} tarefas`}>
              <span className="cal-num">{parseISO(d).getDate()}</span>
              <span className="cal-dots">
                {shown.map((t) => {
                  const color = (t.project_id && projectById.get(t.project_id)?.color) || NO_PROJECT
                  return (
                    <i
                      key={t.id}
                      className={t.status === 'concluida' ? 'done' : ''}
                      style={t.status === 'concluida' ? { borderColor: color } : { background: color }}
                    />
                  )
                })}
                {list.length > MAX_DOTS && <b>+{list.length - MAX_DOTS}</b>}
              </span>
            </button>
          )
        })}
      </div>

      <section className="cal-list">
        <h3 className="day-head">
          <span className="day-name">{selected === today ? 'Hoje' : selDate.toLocaleDateString('pt-BR', { weekday: 'long' })}</span>
          <span className="day-num">{selDate.getDate()}</span>
          <span className="cal-sub">
            {MONTHS[selDate.getMonth()]}
            {isHoliday(selected) ? ' · feriado' : ''}
          </span>
          <button className="add-btn" title="Nova tarefa neste dia" onClick={() => onNew({ due_date: selected })}>
            <Icon name="plus" size={16} />
          </button>
        </h3>
        {dayTasks.length === 0 ? (
          <p className="empty cal-empty">Nada marcado para este dia.</p>
        ) : (
          dayTasks.map((t) => <TaskCard key={t.id} task={t} onOpen={onOpen} showDue={false} />)
        )}
      </section>
    </div>
  )
}
