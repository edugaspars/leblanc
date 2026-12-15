import { describe, expect, it } from 'vitest'
import { isFarRecurring } from './state'
import { newTask } from './lib/types'

const weekly = { freq: 'monthly' as const, interval: 1 }

describe('recorrente distante', () => {
  const today = '2026-12-15'
  it('esconde a do mês que vem quando falta mais de 7 dias', () => {
    expect(isFarRecurring(newTask({ recurrence: weekly, due_date: '2027-01-14' }), today)).toBe(true)
  })
  it('mostra quando falta até 7 dias, mesmo virando o mês', () => {
    expect(isFarRecurring(newTask({ recurrence: weekly, due_date: '2027-01-04' }), today)).toBe(true)
    expect(isFarRecurring(newTask({ recurrence: weekly, due_date: '2026-12-22' }), today)).toBe(false)
  })
  it('mostra qualquer uma deste mês', () => {
    expect(isFarRecurring(newTask({ recurrence: weekly, due_date: '2026-12-30' }), today)).toBe(false)
  })
  it('não mexe em tarefa comum nem em andamento', () => {
    expect(isFarRecurring(newTask({ due_date: '2027-03-01' }), today)).toBe(false)
    expect(isFarRecurring(newTask({ recurrence: weekly, status: 'andamento', due_date: '2027-03-01' }), today)).toBe(false)
  })
})
