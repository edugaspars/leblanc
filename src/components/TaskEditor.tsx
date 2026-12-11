import { useEffect, useRef, useState } from 'react'
import { formatDateTime, parseISO, todayISO, WEEKDAY_SHORT } from '../lib/dates'
import { describeRecurrence } from '../lib/recurrence'
import { PRIORITIES, STATUSES, uid, type Priority, type Recurrence, type Status, type Task } from '../lib/types'
import { useApp } from '../state'
import { Modal } from './Modal'

interface Props {
  task: Task
  isNew: boolean
  onClose: () => void
}

/** Ordem de exibição dos dias: segunda a domingo. */
const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0]

export function TaskEditor({ task, isNew, onClose }: Props) {
  const { visibleProjects, saveTask, deleteTask } = useApp()
  const [t, setT] = useState<Task>(task)
  const [newItem, setNewItem] = useState('')
  const titleRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (isNew) titleRef.current?.focus()
  }, [isNew])

  const set = <K extends keyof Task>(k: K, v: Task[K]) => setT((x) => ({ ...x, [k]: v }))

  const save = async () => {
    await saveTask(t)
    onClose()
  }

  const remove = async () => {
    if (!confirm(`Excluir a tarefa "${t.title || 'sem título'}"? Isso não pode ser desfeito.`)) return
    await deleteTask(t.id)
    onClose()
  }

  // ---------- subtarefas ----------
  const addItem = () => {
    const text = newItem.trim()
    if (!text) return
    set('checklist', [...t.checklist, { id: uid(), text, done: false }])
    setNewItem('')
  }

  // ---------- recorrência ----------
  const setFreq = (freq: '' | Recurrence['freq']) => {
    if (!freq) return set('recurrence', null)
    const base = t.due_date ?? todayISO()
    const r: Recurrence = { freq, interval: t.recurrence?.interval ?? 1 }
    if (freq === 'weekly') r.weekdays = [parseISO(base).getDay()]
    if (freq === 'monthly') r.monthday = parseISO(base).getDate()
    set('recurrence', r)
  }
  const setRec = (patch: Partial<Recurrence>) => t.recurrence && set('recurrence', { ...t.recurrence, ...patch })
  const toggleWeekday = (d: number) => {
    const cur = t.recurrence?.weekdays ?? []
    const next = cur.includes(d) ? cur.filter((x) => x !== d) : [...cur, d]
    if (next.length) setRec({ weekdays: next })
  }

  return (
    <Modal
      title={isNew ? 'Nova tarefa' : 'Editar tarefa'}
      onClose={onClose}
      footer={
        <>
          {!isNew && (
            <button className="btn danger" onClick={() => void remove()}>
              Excluir
            </button>
          )}
          <span className="spacer" />
          <button className="btn" onClick={onClose}>
            Cancelar
          </button>
          <button className="btn primary" onClick={() => void save()}>
            Salvar
          </button>
        </>
      }
    >
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault()
          void save()
        }}
      >
        <label className="field">
          <span>Título</span>
          <input ref={titleRef} value={t.title} onChange={(e) => set('title', e.target.value)} required />
        </label>

        <div className="grid2">
          <label className="field">
            <span>Status</span>
            <select value={t.status} onChange={(e) => set('status', e.target.value as Status)}>
              {STATUSES.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Prioridade</span>
            <select value={t.priority} onChange={(e) => set('priority', Number(e.target.value) as Priority)}>
              {PRIORITIES.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Prazo</span>
            <input type="date" value={t.due_date ?? ''} onChange={(e) => set('due_date', e.target.value || null)} />
          </label>
          <label className="field">
            <span>Projeto</span>
            <select value={t.project_id ?? ''} onChange={(e) => set('project_id', e.target.value || null)}>
              <option value="">Sem projeto</option>
              {visibleProjects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
        </div>

        <label className="field">
          <span>Responsável</span>
          <input value={t.assignee} onChange={(e) => set('assignee', e.target.value)} placeholder="Quem faz" />
        </label>

        <label className="field">
          <span>Documentação</span>
          <textarea
            rows={6}
            value={t.notes}
            onChange={(e) => set('notes', e.target.value)}
            placeholder="Anotações, decisões, links…"
          />
        </label>

        <fieldset className="field">
          <span>Subtarefas</span>
          <ul className="checklist">
            {t.checklist.map((c) => (
              <li key={c.id}>
                <input
                  type="checkbox"
                  checked={c.done}
                  aria-label="Concluir subtarefa"
                  onChange={() =>
                    set(
                      'checklist',
                      t.checklist.map((x) => (x.id === c.id ? { ...x, done: !x.done } : x)),
                    )
                  }
                />
                <input
                  className={c.done ? 'struck' : ''}
                  value={c.text}
                  aria-label="Texto da subtarefa"
                  onChange={(e) =>
                    set(
                      'checklist',
                      t.checklist.map((x) => (x.id === c.id ? { ...x, text: e.target.value } : x)),
                    )
                  }
                />
                <button
                  type="button"
                  className="icon-btn"
                  title="Remover"
                  onClick={() => set('checklist', t.checklist.filter((x) => x.id !== c.id))}
                >
                  ✕
                </button>
              </li>
            ))}
          </ul>
          <div className="row">
            <input
              value={newItem}
              placeholder="Nova subtarefa"
              onChange={(e) => setNewItem(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  addItem()
                }
              }}
            />
            <button type="button" className="btn" onClick={addItem}>
              Adicionar
            </button>
          </div>
        </fieldset>

        <fieldset className="field">
          <span>Repetir</span>
          <div className="row wrap">
            <select value={t.recurrence?.freq ?? ''} onChange={(e) => setFreq(e.target.value as '' | Recurrence['freq'])}>
              <option value="">Não repete</option>
              <option value="daily">Diariamente</option>
              <option value="weekly">Semanalmente</option>
              <option value="monthly">Mensalmente</option>
            </select>
            {t.recurrence && (
              <label className="inline">
                a cada
                <input
                  type="number"
                  min={1}
                  max={99}
                  className="num"
                  value={t.recurrence.interval}
                  onChange={(e) => setRec({ interval: Math.max(1, Number(e.target.value) || 1) })}
                />
                {t.recurrence.freq === 'daily' ? 'dia(s)' : t.recurrence.freq === 'weekly' ? 'semana(s)' : 'mês(es)'}
              </label>
            )}
            {t.recurrence?.freq === 'monthly' && (
              <label className="inline">
                no dia
                <input
                  type="number"
                  min={1}
                  max={31}
                  className="num"
                  value={t.recurrence.monthday ?? 1}
                  onChange={(e) => setRec({ monthday: Math.min(31, Math.max(1, Number(e.target.value) || 1)) })}
                />
              </label>
            )}
          </div>
          {t.recurrence?.freq === 'weekly' && (
            <div className="row wrap">
              {WEEK_ORDER.map((d) => (
                <button
                  type="button"
                  key={d}
                  className={`chip${t.recurrence?.weekdays?.includes(d) ? ' on' : ''}`}
                  onClick={() => toggleWeekday(d)}
                >
                  {WEEKDAY_SHORT[d]}
                </button>
              ))}
            </div>
          )}
          {t.recurrence && (
            <small className="hint">
              {describeRecurrence(t.recurrence)}. Ao concluir, a próxima tarefa é criada automaticamente.
            </small>
          )}
        </fieldset>

        {!isNew && (
          <small className="hint">
            Criada em {formatDateTime(t.created_at)}
            {t.completed_at && ` · concluída em ${formatDateTime(t.completed_at)}`}
            {t.archived_at && ` · arquivada em ${formatDateTime(t.archived_at)}`}
          </small>
        )}
        <button type="submit" hidden />
      </form>
    </Modal>
  )
}
