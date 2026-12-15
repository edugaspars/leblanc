import { useMemo, useState } from 'react'
import { buildPrompt, isNewProjectRef, newProjectName, parsePayload, planChanges, type Plan } from '../lib/ai'
import { todayISO } from '../lib/dates'
import { newProject, type Task } from '../lib/types'
import { useApp } from '../state'
import { Icon } from './Icon'
import { Modal } from './Modal'
import { COLORS } from './ProjectsDialog'

const appUrl = () => `${location.origin}${import.meta.env.BASE_URL}`

/** Passo a passo: copiar as tarefas para o Claude e, se o link não abrir, colar a resposta. */
export function AiDialog({ onClose, onPreview }: { onClose: () => void; onPreview: (text: string) => void }) {
  const { tasks, projects } = useApp()
  const open = useMemo(() => tasks.filter((t) => !t.archived_at), [tasks])
  const [copied, setCopied] = useState(false)
  const [manual, setManual] = useState<string | null>(null)
  const [reply, setReply] = useState('')

  const copy = async (thenOpen: boolean) => {
    const text = buildPrompt(open, projects, appUrl(), todayISO())
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      if (thenOpen) window.open('https://claude.ai/new', '_blank', 'noopener')
    } catch {
      setManual(text)
    }
  }

  return (
    <Modal title="Organizar com o Claude" onClose={onClose}>
      <ol className="ai-steps">
        <li>
          <strong>Copie suas tarefas</strong>
          <p>
            Vão {open.length === 1 ? '1 tarefa' : `${open.length} tarefas`} (as arquivadas ficam de fora) e as
            instruções para o Claude responder no formato certo.
          </p>
          <div className="row wrap">
            <button className="btn primary" onClick={() => void copy(true)}>
              {copied ? <Icon name="check" size={16} /> : null}
              {copied ? 'Copiado' : 'Copiar e abrir o Claude'}
            </button>
            <button className="btn" onClick={() => void copy(false)}>
              Só copiar
            </button>
          </div>
          {manual && (
            <textarea readOnly value={manual} rows={6} onFocus={(e) => e.currentTarget.select()} aria-label="Texto para copiar" />
          )}
        </li>
        <li>
          <strong>Cole numa conversa nova e peça o que quiser</strong>
          <p>“Cria as tarefas desta reunião: …”, “reorganiza minha semana”, “marca como concluída a do boleto”.</p>
        </li>
        <li>
          <strong>Toque em “Aplicar no Leblanc” na resposta</strong>
          <p>O app abre com uma prévia. Nada é salvo antes de você confirmar.</p>
        </li>
      </ol>
      <div className="field">
        <span>O link não abriu? Cole aqui a resposta do Claude</span>
        <textarea value={reply} onChange={(e) => setReply(e.target.value)} rows={3} style={{ minHeight: 80 }} placeholder="Cole o link ou o bloco de código" />
      </div>
      <div className="row">
        <button className="btn" disabled={!reply.trim()} onClick={() => onPreview(reply)}>
          Ver mudanças
        </button>
      </div>
    </Modal>
  )
}

/** Prévia das mudanças vindas da IA; só grava o que estiver marcado. */
export function AiPreview({ text, onClose }: { text: string; onClose: () => void }) {
  const { tasks, projects, saveTask, saveProject, deleteTask } = useApp()
  // recalculada se os dados mudarem (ex.: a primeira sincronização chega depois do link)
  const result = useMemo<{ plan?: Plan; error?: string }>(() => {
    try {
      return { plan: planChanges(parsePayload(text), tasks, projects) }
    } catch (e) {
      return { error: e instanceof Error ? e.message : String(e) }
    }
  }, [text, tasks, projects])
  const [off, setOff] = useState<Set<string>>(new Set())
  const [busy, setBusy] = useState(false)
  const plan = result.plan
  const selected = plan ? plan.changes.filter((c) => !off.has(c.key)) : []

  const apply = async () => {
    setBusy(true)
    const created = new Map<string, string>()
    let count = projects.length
    const projectId = async (id: string | null) => {
      if (!isNewProjectRef(id)) return id
      const name = newProjectName(id)
      const key = name.toLowerCase()
      const existing = projects.find((p) => p.name.trim().toLowerCase() === key)
      if (existing) return existing.id
      if (!created.has(key)) {
        const p = newProject({ name, color: COLORS[count % COLORS.length], position: count })
        count++
        created.set(key, p.id)
        await saveProject(p)
      }
      return created.get(key)!
    }
    // a lista é fixada aqui: aplicar muda os dados e recalcularia a prévia
    for (const c of [...selected]) {
      if (c.kind === 'excluir' && c.before) {
        await deleteTask(c.before.id)
      } else if (c.after) {
        const t: Task = { ...c.after, project_id: await projectId(c.after.project_id) }
        if (c.kind === 'criar' && t.status === 'concluida') t.completed_at = new Date().toISOString()
        await saveTask(t)
      }
    }
    setBusy(false)
    onClose()
  }

  const toggle = (key: string) =>
    setOff((s) => {
      const n = new Set(s)
      if (n.has(key)) n.delete(key)
      else n.add(key)
      return n
    })

  const KIND = { criar: 'Nova', editar: 'Alterar', excluir: 'Excluir' } as const

  return (
    <Modal
      title="Mudanças do Claude"
      onClose={onClose}
      footer={
        <>
          <span className="spacer" />
          <button className="btn" onClick={onClose}>
            Cancelar
          </button>
          <button className="btn primary" disabled={!selected.length || busy} onClick={() => void apply()}>
            {selected.length ? `Aplicar ${selected.length}` : 'Aplicar'}
          </button>
        </>
      }
    >
      {result.error && <p className="ai-problem">{result.error}</p>}
      {plan && !plan.changes.length && !plan.problems.length && <p className="hint">Nenhuma mudança para aplicar.</p>}
      {plan && plan.changes.length > 0 && (
        <ul className="ai-changes">
          {plan.changes.map((c) => (
            <li key={c.key} className={off.has(c.key) ? 'off' : ''}>
              <input
                type="checkbox"
                checked={!off.has(c.key)}
                onChange={() => toggle(c.key)}
                aria-label={`${KIND[c.kind]}: ${c.title}`}
              />
              <div>
                <div className="ai-title">
                  <span className={`ai-kind ${c.kind}`}>{KIND[c.kind]}</span>
                  {c.title}
                </div>
                {c.lines.map((l, i) => (
                  <div key={i} className="ai-line">
                    {l}
                  </div>
                ))}
                {c.newProjects.length > 0 && <div className="ai-line">Projeto novo: {c.newProjects.join(', ')}</div>}
              </div>
            </li>
          ))}
        </ul>
      )}
      {plan && plan.problems.length > 0 && (
        <div className="ai-problems">
          {plan.problems.map((p, i) => (
            <p key={i} className="ai-problem">
              {p}
            </p>
          ))}
        </div>
      )}
    </Modal>
  )
}
