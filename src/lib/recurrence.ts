import { addDays, clampedDate, daysInMonth, parseISO, startOfWeek, toISO, weekdayOf, WEEKDAY_SHORT } from './dates'
import { isBusinessDay } from './holidays'
import type { Recurrence } from './types'

const interval = (r: Recurrence) => Math.max(1, Math.floor(r.interval || 1))

export const WEEKDAY_LONG = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado']
export const MONTH_LONG = [
  'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
  'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro',
]

/** Normaliza (ano, mês) para mês entre 0 e 11. */
function ym(year: number, month0: number): [number, number] {
  return [year + Math.floor(month0 / 12), ((month0 % 12) + 12) % 12]
}

/** A data que a regra mensal escolhe no mês (year, month0). */
export function dateInMonth(year: number, month0: number, r: Recurrence): string {
  const [y, m] = ym(year, month0)
  const last = daysInMonth(y, m)
  const day = (d: number) => toISO(new Date(y, m, d, 12))
  const nth = r.nth ?? 1

  switch (r.monthMode ?? 'day') {
    case 'lastDay':
      return day(last)
    case 'businessDay': {
      const days = Array.from({ length: last }, (_, i) => day(i + 1)).filter(isBusinessDay)
      if (!days.length) return day(last)
      return nth === -1 ? days[days.length - 1] : days[Math.min(nth, days.length) - 1]
    }
    case 'weekday': {
      const wd = r.weekday ?? 1
      const matches = Array.from({ length: last }, (_, i) => day(i + 1)).filter((d) => weekdayOf(d) === wd)
      return nth === -1 ? matches[matches.length - 1] : matches[Math.min(nth, matches.length) - 1]
    }
    default:
      return clampedDate(y, m, r.monthday ?? 1)
  }
}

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

  const base = parseISO(after)

  if (r.freq === 'yearly') {
    const month = r.month ?? base.getMonth()
    const day = r.monthday ?? base.getDate()
    const sameYear = clampedDate(base.getFullYear(), month, day)
    if (sameYear > after) return sameYear
    return clampedDate(base.getFullYear() + n, month, day)
  }

  // mensal
  const rule = r.monthMode ? r : { ...r, monthday: r.monthday ?? base.getDate() }
  const sameMonth = dateInMonth(base.getFullYear(), base.getMonth(), rule)
  if (sameMonth > after) return sameMonth
  return dateInMonth(base.getFullYear(), base.getMonth() + n, rule)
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

export const ordinal = (n: number) => (n === -1 ? 'último' : `${n}º`)

function ordinalWeekday(nth: number, wd: number): string {
  // "última sexta-feira", "2ª segunda-feira", "último sábado"
  const fem = wd >= 1 && wd <= 5
  if (nth === -1) return `${fem ? 'última' : 'último'} ${WEEKDAY_LONG[wd]}`
  return `${nth}${fem ? 'ª' : 'º'} ${WEEKDAY_LONG[wd]}`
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
  if (r.freq === 'yearly') {
    const every = n === 1 ? 'Todo ano' : `A cada ${n} anos`
    return r.month !== undefined && r.monthday ? `${every}, em ${r.monthday} de ${MONTH_LONG[r.month]}` : every
  }
  const every = n === 1 ? 'Todo mês' : `A cada ${n} meses`
  switch (r.monthMode ?? 'day') {
    case 'lastDay':
      return `${every}, no último dia`
    case 'businessDay':
      return `${every}, no ${ordinal(r.nth ?? 1)} dia útil`
    case 'weekday':
      return `${every}, na ${ordinalWeekday(r.nth ?? 1, r.weekday ?? 1)}`.replace('na último', 'no último').replace(/na (\d+)º/, 'no $1º')
    default:
      return r.monthday ? `${every}, dia ${r.monthday}` : every
  }
}
