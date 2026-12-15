import { addDays, toISO, weekdayOf } from './dates'

// Feriados nacionais do Brasil (Lei 662/1949, Lei 6.802/1980, Lei 14.759/2023)
// e Sexta-feira Santa. Carnaval e Corpus Christi são ponto facultativo e não entram.
const FIXED = ['01-01', '04-21', '05-01', '09-07', '10-12', '11-02', '11-15', '12-25']

/** Domingo de Páscoa (algoritmo de Meeus/Jones/Butcher). */
function easter(year: number): string {
  const a = year % 19
  const b = Math.floor(year / 100)
  const c = year % 100
  const d = Math.floor(b / 4)
  const e = b % 4
  const f = Math.floor((b + 8) / 25)
  const g = Math.floor((b - f + 1) / 3)
  const h = (19 * a + b - d - g + 15) % 30
  const i = Math.floor(c / 4)
  const k = c % 4
  const l = (32 + 2 * e + 2 * i - h - k) % 7
  const m = Math.floor((a + 11 * h + 22 * l) / 451)
  const month = Math.floor((h + l - 7 * m + 114) / 31)
  const day = ((h + l - 7 * m + 114) % 31) + 1
  return toISO(new Date(year, month - 1, day, 12))
}

const cache = new Map<number, Set<string>>()

function holidaysOf(year: number): Set<string> {
  let set = cache.get(year)
  if (!set) {
    set = new Set(FIXED.map((md) => `${year}-${md}`))
    if (year >= 2024) set.add(`${year}-11-20`) // Dia da Consciência Negra
    set.add(addDays(easter(year), -2)) // Sexta-feira Santa
    cache.set(year, set)
  }
  return set
}

export const isHoliday = (iso: string) => holidaysOf(Number(iso.slice(0, 4))).has(iso)

export function isBusinessDay(iso: string): boolean {
  const wd = weekdayOf(iso)
  return wd !== 0 && wd !== 6 && !isHoliday(iso)
}
