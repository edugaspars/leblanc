import { addDays, clampedDate, parseISO, startOfWeek, weekdayOf, WEEKDAY_SHORT } from './dates'
import type { Recurrence } from './types'

const interval = (r: Recurrence) => Math.max(1, Math.floor(r.interval || 1))

/** Próxima ocorrência estritamente depois de `after` (AAAA-MM-DD). */
export function nextOccurrence(after: string, r: Recurrence): string {
  const n = interval(r)
  if (r.freq === 'daily') return addDays(after, n)

  if (r.freq === 'weekly') {
    const days = r.weekdays?.length ? r.weekdays : [weekdayOf(after)]
    const ws = startOfWeek(after)
    // restante da semana atual
    for (let d = addDays(after, 1); d <= addDays(ws, 6); d = addDays(d, 1)) {
      if (days.includes(weekdayOf(d))) return d
    }
    // semana seguinte do ciclo
    const next = addDays(ws, 7 * n)
    for (let i = 0; i < 7; i++) {
      const d = addDays(next, i)
      if (days.includes(weekdayOf(d))) return d
    }
    return addDays(after, 7 * n)
  }

  // mensal
  const base = parseISO(after)
  const day = r.monthday ?? base.getDate()
  const sameMonth = clampedDate(base.getFullYear(), base.getMonth(), day)
  if (sameMonth > after) return sameMonth
  return clampedDate(base.getFullYear(), base.getMonth() + n, day)
}

/** Primeira ocorrência a partir de `from` (inclusive). */
export function firstOccurrence(from: string, r: Recurrence): string {
  if (r.freq === 'daily') return from
  return nextOccurrence(addDays(from, -1), r)
}

/**
 * Prazo da próxima tarefa quando uma recorrente é concluída.
 * Parte do prazo atual (ou de hoje) e pula ocorrências que já passaram.
 */
export function nextDueAfterCompletion(dueDate: string | null, r: Recurrence, today: string): string {
  let d = nextOccurrence(dueDate ?? today, r)
  for (let i = 0; d < today && i < 1000; i++) d = nextOccurrence(d, r)
  return d
}

export function describeRecurrence(r: Recurrence): string {
  const n = interval(r)
  if (r.freq === 'daily') return n === 1 ? 'Todo dia' : `A cada ${n} dias`
  if (r.freq === 'weekly') {
    const days = (r.weekdays ?? [])
      .slice()
      .sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7))
      .map((d) => WEEKDAY_SHORT[d])
      .join(', ')
    const every = n === 1 ? 'Toda semana' : `A cada ${n} semanas`
    return days ? `${every}: ${days}` : every
  }
  const every = n === 1 ? 'Todo mês' : `A cada ${n} meses`
  return r.monthday ? `${every}, dia ${r.monthday}` : every
}
