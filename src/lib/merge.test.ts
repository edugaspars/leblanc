import { describe, expect, it } from 'vitest'
import { emptySnapshot, merge, sameData, type Snapshot } from './merge'
import { newProject, newTask } from './types'

const snap = (p: Partial<Snapshot>): Snapshot => ({ ...emptySnapshot(), ...p })
const T1 = '2026-12-10T10:00:00.000Z'
const T2 = '2026-12-10T11:00:00.000Z'
const T3 = '2026-12-10T12:00:00.000Z'

describe('merge', () => {
  it('une tarefas criadas em aparelhos diferentes', () => {
    const a = newTask({ title: 'no celular' })
    const b = newTask({ title: 'no computador' })
    const m = merge(snap({ tasks: [a] }), snap({ tasks: [b] }))
    expect(m.tasks.map((t) => t.title).sort()).toEqual(['no celular', 'no computador'])
  })
  it('fica com a edição mais recente', () => {
    const t = newTask({ title: 'v1', updated_at: T1 })
    const m = merge(snap({ tasks: [{ ...t, title: 'v2', updated_at: T2 }] }), snap({ tasks: [t] }))
    expect(m.tasks[0].title).toBe('v2')
    expect(merge(snap({ tasks: [t] }), snap({ tasks: [{ ...t, title: 'v2', updated_at: T2 }] })).tasks[0].title).toBe('v2')
  })
  it('exclusão em um aparelho remove do outro', () => {
    const t = newTask({ updated_at: T1 })
    const m = merge(snap({ deleted: [{ id: t.id, deleted_at: T2 }] }), snap({ tasks: [t] }))
    expect(m.tasks).toHaveLength(0)
    expect(m.deleted).toHaveLength(1)
  })
  it('edição depois da exclusão vence', () => {
    const t = newTask({ updated_at: T3 })
    const m = merge(snap({ deleted: [{ id: t.id, deleted_at: T2 }] }), snap({ tasks: [t] }))
    expect(m.tasks).toHaveLength(1)
  })
  it('esquece exclusões antigas', () => {
    const m = merge(snap({ deleted: [{ id: 'x', deleted_at: '2020-01-01T00:00:00.000Z' }] }), emptySnapshot())
    expect(m.deleted).toHaveLength(0)
  })
  it('é estável: juntar duas vezes não muda nada', () => {
    const a = snap({ tasks: [newTask({ title: 'a' })], projects: [newProject({ name: 'P' })] })
    const b = snap({ tasks: [newTask({ title: 'b' })] })
    const m = merge(a, b)
    expect(sameData(merge(m, b), m)).toBe(true)
    expect(sameData(merge(b, a), m)).toBe(true)
  })
})
