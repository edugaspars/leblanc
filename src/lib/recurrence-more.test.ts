import { describe, expect, it } from 'vitest'
import { isBusinessDay, isHoliday } from './holidays'
import { dateInMonth, describeRecurrence, firstOccurrence, nextDueAfterCompletion, nextOccurrence } from './recurrence'
import type { Recurrence } from './types'

const monthly = (p: Partial<Recurrence>): Recurrence => ({ freq: 'monthly', interval: 1, ...p })

describe('feriados nacionais', () => {
  it('fixos, Consciência Negra e Sexta-feira Santa', () => {
    expect(isHoliday('2026-12-25')).toBe(true)
    expect(isHoliday('2026-11-20')).toBe(true)
    expect(isHoliday('2023-11-20')).toBe(false) // virou nacional em 2024
    expect(isHoliday('2026-04-03')).toBe(true) // Páscoa 2026 = 5/abr
    expect(isHoliday('2027-03-26')).toBe(true) // Páscoa 2027 = 28/mar
    expect(isHoliday('2026-12-24')).toBe(false)
  })
  it('dia útil', () => {
    expect(isBusinessDay('2026-12-14')).toBe(true) // segunda
    expect(isBusinessDay('2026-12-19')).toBe(false) // sábado
    expect(isBusinessDay('2026-12-25')).toBe(false) // Natal, sexta
  })
})

describe('mensal: último dia', () => {
  it('respeita o tamanho de cada mês', () => {
    const r = monthly({ monthMode: 'lastDay' })
    expect(nextOccurrence('2026-12-15', r)).toBe('2026-12-31')
    expect(nextOccurrence('2026-12-31', r)).toBe('2027-01-31')
    expect(nextOccurrence('2027-01-31', r)).toBe('2027-02-28')
    expect(nextOccurrence('2028-01-31', r)).toBe('2028-02-29')
  })
})

describe('mensal: dia útil', () => {
  it('5º dia útil', () => {
    // jan/2027: 1 (sex) é feriado → úteis 4,5,6,7,8
    expect(dateInMonth(2027, 0, monthly({ monthMode: 'businessDay', nth: 5 }))).toBe('2027-01-08')
    // dez/2026: 1 (ter) → 1,2,3,4,7
    expect(dateInMonth(2026, 11, monthly({ monthMode: 'businessDay', nth: 5 }))).toBe('2026-12-07')
  })
  it('último dia útil', () => {
    const r = monthly({ monthMode: 'businessDay', nth: -1 })
    expect(dateInMonth(2026, 11, r)).toBe('2026-12-31') // quinta
    expect(dateInMonth(2027, 1, r)).toBe('2027-02-26') // 28/fev é domingo
    expect(dateInMonth(2027, 4, r)).toBe('2027-05-31') // segunda
    expect(nextOccurrence('2026-12-31', r)).toBe('2027-01-29') // 30 e 31/jan são fim de semana
  })
})

describe('mensal: dia da semana', () => {
  it('2ª segunda-feira', () => {
    const r = monthly({ monthMode: 'weekday', nth: 2, weekday: 1 })
    expect(nextOccurrence('2026-12-01', r)).toBe('2026-12-14')
    expect(nextOccurrence('2026-12-14', r)).toBe('2027-01-11')
  })
  it('última sexta-feira', () => {
    const r = monthly({ monthMode: 'weekday', nth: -1, weekday: 5 })
    expect(nextOccurrence('2026-12-15', r)).toBe('2026-12-25')
    expect(nextOccurrence('2026-12-25', r)).toBe('2027-01-29')
  })
})

describe('anual', () => {
  it('todo 15 de janeiro', () => {
    const r: Recurrence = { freq: 'yearly', interval: 1, month: 0, monthday: 15 }
    expect(nextOccurrence('2026-12-15', r)).toBe('2027-01-15')
    expect(nextOccurrence('2027-01-15', r)).toBe('2028-01-15')
    expect(firstOccurrence('2027-01-15', r)).toBe('2027-01-15')
  })
  it('29 de fevereiro vira 28 em anos comuns', () => {
    const r: Recurrence = { freq: 'yearly', interval: 1, month: 1, monthday: 29 }
    expect(nextOccurrence('2028-02-29', r)).toBe('2029-02-28')
  })
  it('a cada 2 anos e atraso', () => {
    const r: Recurrence = { freq: 'yearly', interval: 2, month: 5, monthday: 10 }
    expect(nextOccurrence('2026-06-10', r)).toBe('2028-06-10')
    expect(nextDueAfterCompletion('2020-06-10', r, '2026-12-15')).toBe('2028-06-10')
  })
})

describe('compatibilidade e textos', () => {
  it('regra mensal antiga (sem monthMode) continua funcionando', () => {
    expect(nextOccurrence('2026-12-10', { freq: 'monthly', interval: 1, monthday: 30 })).toBe('2026-12-30')
  })
  it('descrições', () => {
    expect(describeRecurrence(monthly({ monthMode: 'businessDay', nth: 5 }))).toBe('Todo mês, no 5º dia útil')
    expect(describeRecurrence(monthly({ monthMode: 'businessDay', nth: -1 }))).toBe('Todo mês, no último dia útil')
    expect(describeRecurrence(monthly({ monthMode: 'weekday', nth: 2, weekday: 1 }))).toBe('Todo mês, na 2ª segunda-feira')
    expect(describeRecurrence(monthly({ monthMode: 'weekday', nth: -1, weekday: 6 }))).toBe('Todo mês, no último sábado')
    expect(describeRecurrence(monthly({ monthMode: 'weekday', nth: 1, weekday: 0 }))).toBe('Todo mês, no 1º domingo')
    expect(describeRecurrence(monthly({ monthMode: 'lastDay' }))).toBe('Todo mês, no último dia')
    expect(describeRecurrence({ freq: 'yearly', interval: 1, month: 0, monthday: 15 })).toBe('Todo ano, em 15 de janeiro')
  })
})
