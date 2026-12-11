import { describe, expect, it } from 'vitest'
import { describeRecurrence, firstOccurrence, nextDueAfterCompletion, nextOccurrence } from './recurrence'

// 2026-12-14 é uma segunda-feira
describe('nextOccurrence', () => {
  it('diária', () => {
    expect(nextOccurrence('2026-12-14', { freq: 'daily', interval: 1 })).toBe('2026-12-15')
    expect(nextOccurrence('2026-12-31', { freq: 'daily', interval: 3 })).toBe('2027-01-03')
  })
  it('semanal: toda segunda', () => {
    expect(nextOccurrence('2026-12-14', { freq: 'weekly', interval: 1, weekdays: [1] })).toBe('2026-12-21')
    expect(nextOccurrence('2026-12-16', { freq: 'weekly', interval: 1, weekdays: [1] })).toBe('2026-12-21')
  })
  it('semanal: segunda e quarta', () => {
    const r = { freq: 'weekly' as const, interval: 1, weekdays: [1, 3] }
    expect(nextOccurrence('2026-12-14', r)).toBe('2026-12-16')
    expect(nextOccurrence('2026-12-16', r)).toBe('2026-12-21')
  })
  it('semanal com domingo (fim da semana)', () => {
    const r = { freq: 'weekly' as const, interval: 1, weekdays: [0] }
    expect(nextOccurrence('2026-12-14', r)).toBe('2026-12-20')
    expect(nextOccurrence('2026-12-20', r)).toBe('2026-12-27')
  })
  it('a cada 2 semanas', () => {
    expect(nextOccurrence('2026-12-14', { freq: 'weekly', interval: 2, weekdays: [1] })).toBe('2026-12-28')
  })
  it('mensal, limitando ao fim do mês', () => {
    expect(nextOccurrence('2026-12-05', { freq: 'monthly', interval: 1, monthday: 10 })).toBe('2026-12-10')
    expect(nextOccurrence('2026-12-10', { freq: 'monthly', interval: 1, monthday: 10 })).toBe('2027-01-10')
    expect(nextOccurrence('2027-01-31', { freq: 'monthly', interval: 1, monthday: 31 })).toBe('2027-02-28')
    expect(nextOccurrence('2026-11-30', { freq: 'monthly', interval: 3, monthday: 30 })).toBe('2027-02-28')
  })
})

describe('firstOccurrence', () => {
  it('inclui o próprio dia', () => {
    expect(firstOccurrence('2026-12-14', { freq: 'weekly', interval: 1, weekdays: [1] })).toBe('2026-12-14')
    expect(firstOccurrence('2026-12-15', { freq: 'weekly', interval: 1, weekdays: [1] })).toBe('2026-12-21')
    expect(firstOccurrence('2026-12-15', { freq: 'daily', interval: 2 })).toBe('2026-12-15')
  })
})

describe('nextDueAfterCompletion', () => {
  const weekly = { freq: 'weekly' as const, interval: 1, weekdays: [1] }
  it('concluída em dia: próxima semana', () => {
    expect(nextDueAfterCompletion('2026-12-14', weekly, '2026-12-14')).toBe('2026-12-21')
  })
  it('concluída com atraso: pula as que já passaram', () => {
    expect(nextDueAfterCompletion('2026-11-02', weekly, '2026-12-16')).toBe('2026-12-21')
  })
  it('concluída adiantada: mantém a sequência', () => {
    expect(nextDueAfterCompletion('2026-12-21', weekly, '2026-12-16')).toBe('2026-12-28')
  })
  it('sem prazo: parte de hoje', () => {
    expect(nextDueAfterCompletion(null, { freq: 'daily', interval: 1 }, '2026-12-16')).toBe('2026-12-17')
  })
})

describe('describeRecurrence', () => {
  it('textos', () => {
    expect(describeRecurrence({ freq: 'weekly', interval: 1, weekdays: [3, 1] })).toBe('Toda semana: seg, qua')
    expect(describeRecurrence({ freq: 'monthly', interval: 1, monthday: 5 })).toBe('Todo mês, dia 5')
    expect(describeRecurrence({ freq: 'daily', interval: 2 })).toBe('A cada 2 dias')
  })
})
