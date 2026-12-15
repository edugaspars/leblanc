import { describe, expect, it } from 'vitest'
import { buildPrompt, parsePayload, planChanges, refOf } from './ai'
import { newProject, newTask } from './types'

const trabalho = newProject({ name: 'Trabalho' })
const boleto = newTask({ title: 'Pagar boleto', due_date: '2026-12-30', project_id: trabalho.id, checklist: [{ id: 'c1', text: 'Conferir valor', done: true }] })
const relatorio = newTask({ title: 'Relatório', status: 'andamento' })
const tasks = [boleto, relatorio]
const projects = [trabalho]
const link = (o: unknown) => `https://x.github.io/leblanc/#ia=${encodeURIComponent(JSON.stringify(o))}`

describe('parsePayload', () => {
  it('lê o link inteiro, o trecho com hash e o JSON em bloco de código', () => {
    const data = { leblanc: 1, mudancas: [{ acao: 'criar', titulo: 'A' }] }
    expect(parsePayload(link(data)).mudancas).toHaveLength(1)
    expect(parsePayload(`[Aplicar no Leblanc](${link(data)})`).mudancas).toHaveLength(1)
    expect(parsePayload('```json\n' + JSON.stringify(data, null, 2) + '\n```').mudancas[0].titulo).toBe('A')
  })
  it('tolera % solto e acentos sem codificar', () => {
    const p = parsePayload('#ia={"mudancas":[{"acao":"criar","titulo":"Meta 100% ação"}]}')
    expect(p.mudancas[0].titulo).toBe('Meta 100% ação')
  })
  it('explica quando o texto está quebrado', () => {
    expect(() => parsePayload('#ia=%7B%22mudancas%22%3A%5B')).toThrow(/incompleto|encontrei/)
    expect(() => parsePayload('oi')).toThrow()
  })
})

describe('planChanges', () => {
  it('cria tarefa com projeto novo, prioridade e repetição', () => {
    const { changes, problems } = planChanges(
      parsePayload(link({ mudancas: [{ acao: 'criar', titulo: 'Aluguel', projeto: 'Casa', prioridade: 'alta', prazo: '2027-01-05', repetir: { freq: 'monthly', interval: 1, monthMode: 'businessDay', nth: 5 } }] })),
      tasks,
      projects,
    )
    expect(problems).toEqual([])
    expect(changes[0].kind).toBe('criar')
    expect(changes[0].after?.priority).toBe(1)
    expect(changes[0].after?.project_id).toBe('novo:Casa')
    expect(changes[0].newProjects).toEqual(['Casa'])
    expect(changes[0].lines.join(' ')).toContain('5º dia útil')
  })
  it('edita pela ref curta e mostra só o que mudou', () => {
    const { changes } = planChanges(
      { mudancas: [{ acao: 'editar', ref: refOf(boleto), prazo: '2027-01-30', projeto: 'trabalho', status: 'concluida' }] },
      tasks,
      projects,
    )
    expect(changes).toHaveLength(1)
    expect(changes[0].after?.due_date).toBe('2027-01-30')
    expect(changes[0].after?.project_id).toBe(trabalho.id)
    expect(changes[0].lines.some((l) => l.startsWith('Prazo'))).toBe(true)
    expect(changes[0].lines.some((l) => l.startsWith('Projeto'))).toBe(false)
    expect(changes[0].lines.some((l) => l.startsWith('Status'))).toBe(true)
  })
  it('subtarefas mantêm o que já estava feito', () => {
    const { changes } = planChanges({ mudancas: [{ ref: refOf(boleto), subtarefas: ['Conferir valor', 'Pagar no app'] }] }, tasks, projects)
    expect(changes[0].after?.checklist.map((c) => [c.text, c.done])).toEqual([
      ['Conferir valor', true],
      ['Pagar no app', false],
    ])
    expect(changes[0].after?.checklist[0].id).toBe('c1')
  })
  it('junta duas edições da mesma tarefa e ignora edição que não muda nada', () => {
    const { changes } = planChanges(
      { mudancas: [{ acao: 'editar', ref: refOf(relatorio), prioridade: 'alta' }, { acao: 'editar', ref: refOf(relatorio), prazo: '2027-02-01' }, { acao: 'editar', ref: refOf(boleto), titulo: 'Pagar boleto' }] },
      tasks,
      projects,
    )
    expect(changes).toHaveLength(1)
    expect(changes[0].after?.priority).toBe(1)
    expect(changes[0].after?.due_date).toBe('2027-02-01')
  })
  it('exclui, e aponta problemas sem travar o resto', () => {
    const { changes, problems } = planChanges(
      { mudancas: [{ acao: 'excluir', ref: refOf(relatorio) }, { acao: 'editar', ref: 'zzzz9999', titulo: 'x' }, { acao: 'criar', titulo: 'B', prazo: '30/12', repetir: { freq: 'monthly' } }] },
      tasks,
      projects,
    )
    expect(changes.map((c) => c.kind)).toEqual(['excluir', 'criar'])
    expect(changes[1].after?.due_date).toBeNull()
    expect(problems).toHaveLength(3)
  })
})

describe('buildPrompt', () => {
  it('leva as tarefas com ref, o link do app e as regras', () => {
    const text = buildPrompt(tasks, projects, 'https://x.github.io/leblanc/', '2026-12-15')
    expect(text).toContain(`"ref":"${refOf(boleto)}"`)
    expect(text).toContain('"projeto":"Trabalho"')
    expect(text).toContain('https://x.github.io/leblanc/#ia=')
    expect(text).toContain('Hoje é 2026-12-15')
  })
})
