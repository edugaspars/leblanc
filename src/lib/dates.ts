// Datas sem horário, no formato AAAA-MM-DD, sempre no fuso local do aparelho.

const pad = (n: number) => String(n).padStart(2, '0')

export function toISO(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** Meio-dia local evita problemas com horário de verão. */
export function parseISO(s: string): Date {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d, 12)
}

export const todayISO = () => toISO(new Date())

export function addDays(s: string, n: number): string {
  const d = parseISO(s)
  d.setDate(d.getDate() + n)
  return toISO(d)
}

/** 0 = domingo … 6 = sábado */
export const weekdayOf = (s: string) => parseISO(s).getDay()

/** Semana começando na segunda-feira. */
export function startOfWeek(s: string): string {
  const wd = weekdayOf(s)
  return addDays(s, wd === 0 ? -6 : 1 - wd)
}

export const daysInMonth = (year: number, month0: number) => new Date(year, month0 + 1, 0).getDate()

/** Dia `day` do mês (year, month0), limitado ao último dia do mês. */
export function clampedDate(year: number, month0: number, day: number): string {
  const y = year + Math.floor(month0 / 12)
  const m = ((month0 % 12) + 12) % 12
  return toISO(new Date(y, m, Math.min(day, daysInMonth(y, m)), 12))
}

export const WEEKDAY_SHORT = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb']
const MONTH_SHORT = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']

/** "12/dez" */
export function formatShort(s: string): string {
  const d = parseISO(s)
  return `${d.getDate()}/${MONTH_SHORT[d.getMonth()]}`
}

/** Texto amigável para um prazo: "hoje", "amanhã", "ontem", "seg, 15/dez". */
export function formatDue(s: string, today = todayISO()): string {
  if (s === today) return 'hoje'
  if (s === addDays(today, 1)) return 'amanhã'
  if (s === addDays(today, -1)) return 'ontem'
  return `${WEEKDAY_SHORT[weekdayOf(s)]}, ${formatShort(s)}`
}

export function formatDateTime(iso: string): string {
  const d = new Date(iso)
  return `${formatShort(toISO(d))}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}
