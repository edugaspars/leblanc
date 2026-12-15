import { useEffect, useRef, useState } from 'react'
import { formatDateTime, formatDue, parseISO, todayISO, WEEKDAY_SHORT } from '../lib/dates'
import { describeRecurrence, firstOccurrence, MONTH_LONG, ordinal, WEEKDAY_LONG } from '../lib/recurrence'
import { PRIORITIES, STATUSES, uid, type Priority, type MonthMode, type Recurrence, type Status, type Task } from '../lib/types'
import { useApp } from '../state'
import { Icon } from './Icon'
import { Modal } from './Modal'

interface Props {
  task: Task
  isNew: boolean
  onClose: () => void
}

/** Ordem de exibição dos dias: segunda a domingo. */
const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0]

const UNIT: Record<Recurrence['freq'], string> = {
  daily: 'dia(s)',
  weekly: 'semana(s)',
  monthly: 'mês(es)',
  yearly: 'ano(s)',
}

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
  // ao mudar a regra, o prazo vai para a primeira data que a regra escolhe
  // (a partir do prazo original da tarefa, ou de hoje)
  const ruleBase = task.due_date ?? todayISO()
  const applyRec = (r: Recurrence | null) =>
    setT((x) => ({ ...x, recurrence: r, due_date: r ? firstOccurrence(ruleBase, r) : x.due_date }))

  const setFreq = (freq: '' | Recurrence['freq']) => {
    if (!freq) return applyRec(null)
    const base = parseISO(t.due_date ?? todayISO())
    const r: Recurrence = { freq, interval: t.recurrence?.interval ?? 1 }
    if (freq === 'weekly') r.weekdays = [base.getDay()]
    if (freq === 'monthly') {
      r.monthMode = 'day'
      r.monthday = base.getDate()
    }
    if (freq === 'yearly') {
      r.month = base.getMonth()
      r.monthday = base.getDate()
    }
    applyRec(r)
  }
  const setRec = (patch: Partial<Recurrence>) => t.recurrence && applyRec({ ...t.recurrence, ...patch })
  const toggleWeekday = (d: number) => {
    const cur = t.recurrence?.weekdays ?? []
    const next = cur.includes(d) ? cur.filter((x) => x !== d) : [...cur, d]
    if (next.length) setRec({ weekdays: next })
  }
  const setMonthMode = (mode: MonthMode) => {
    const base = parseISO(t.due_date ?? todayISO())
    if (mode === 'day') setRec({ monthMode: mode, monthday: t.recurrence?.monthday ?? base.getDate() })
    else if (mode === 'lastDay') setRec({ monthMode: mode })
    else if (mode === 'businessDay') setRec({ monthMode: mode, nth: t.recurrence?.nth ?? 5 })
    else setRec({ monthMode: mode, nth: t.recurrence?.nth ?? 1, weekday: t.recurrence?.weekday ?? base.getDay() })
  }
  const clampInt = (v: string, min: number, max: number) => Math.min(max, Math.max(min, Math.floor(Number(v)) || min))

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
          <span className="sr-only">Título</span>
          <input
            ref={titleRef}
            value={t.title}
            placeholder="O que precisa ser feito?"
            onChange={(e) => set('title', e.target.value)}
            required
          />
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
                  <Icon name="close" size={16} />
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
              <option value="yearly">Anualmente</option>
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
                  onChange={(e) => setRec({ interval: clampInt(e.target.value, 1, 99) })}
                />
                {UNIT[t.recurrence.freq]}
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

          {t.recurrence?.freq === 'monthly' && (
            <div className="row wrap">
              <select
                value={t.recurrence.monthMode ?? 'day'}
                onChange={(e) => setMonthMode(e.target.value as MonthMode)}
                aria-label="Quando no mês"
              >
                <option value="day">No dia…</option>
                <option value="lastDay">No último dia do mês</option>
                <option value="businessDay">No dia útil…</option>
                <option value="weekday">No dia da semana…</option>
              </select>
              {(t.recurrence.monthMode ?? 'day') === 'day' && (
                <input
                  type="number"
                  min={1}
                  max={31}
                  className="num"
                  aria-label="Dia do mês"
                  value={t.recurrence.monthday ?? 1}
                  onChange={(e) => setRec({ monthday: clampInt(e.target.value, 1, 31) })}
                />
              )}
              {t.recurrence.monthMode === 'businessDay' && (
                <select
                  value={t.recurrence.nth ?? 1}
                  onChange={(e) => setRec({ nth: Number(e.target.value) })}
                  aria-label="Qual dia útil"
                >
                  {[...Array.from({ length: 10 }, (_, i) => i + 1), -1].map((n) => (
                    <option key={n} value={n}>
                      {ordinal(n)} dia útil
                    </option>
                  ))}
                </select>
              )}
              {t.recurrence.monthMode === 'weekday' && (
                <>
                  <select
                    value={t.recurrence.nth ?? 1}
                    onChange={(e) => setRec({ nth: Number(e.target.value) })}
                    aria-label="Qual ocorrência"
                  >
                    {[1, 2, 3, 4, -1].map((n) => (
                      <option key={n} value={n}>
                        {n === -1 ? 'último(a)' : `${n}º(ª)`}
                      </option>
                    ))}
                  </select>
                  <select
                    value={t.recurrence.weekday ?? 1}
                    onChange={(e) => setRec({ weekday: Number(e.target.value) })}
                    aria-label="Dia da semana"
                  >
                    {WEEK_ORDER.map((d) => (
                      <option key={d} value={d}>
                        {WEEKDAY_LONG[d]}
                      </option>
                    ))}
                  </select>
                </>
              )}
            </div>
          )}

          {t.recurrence?.freq === 'yearly' && (
            <div className="row wrap">
              <label className="inline">
                em
                <input
                  type="number"
                  min={1}
                  max={31}
                  className="num"
                  aria-label="Dia"
                  value={t.recurrence.monthday ?? 1}
                  onChange={(e) => setRec({ monthday: clampInt(e.target.value, 1, 31) })}
                />
                de
              </label>
              <select
                value={t.recurrence.month ?? 0}
                onChange={(e) => setRec({ month: Number(e.target.value) })}
                aria-label="Mês"
              >
                {MONTH_LONG.map((m, i) => (
                  <option key={m} value={i}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
          )}

          {t.recurrence && (
            <small className="hint">
              {describeRecurrence(t.recurrence)}.{t.due_date && ` Próxima: ${formatDue(t.due_date)}.`} Ao concluir, a
              próxima tarefa é criada automaticamente.
              {(t.recurrence.monthMode === 'businessDay') && ' Dias úteis: segunda a sexta, sem feriados nacionais.'}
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
