import { useState } from 'react'
import type { Account } from '../lib/account'
import type { SyncStatus } from '../lib/store'
import { useApp, type View } from '../state'
import { Glass } from './Glass'
import { Icon, type IconName } from './Icon'

export const VIEWS: { id: View; label: string; icon: IconName }[] = [
  { id: 'semana', label: 'Semana', icon: 'calendar' },
  { id: 'mes', label: 'Mês', icon: 'month' },
  { id: 'lista', label: 'Lista', icon: 'list' },
  { id: 'status', label: 'Status', icon: 'columns' },
  { id: 'arquivo', label: 'Arquivo', icon: 'archive' },
]

/** Só aparece texto quando pede atenção; tudo certo = um ícone discreto. */
const SYNC: Record<SyncStatus, { icon: IconName; label?: string; title: string }> = {
  demo: { icon: 'note', label: 'Demonstração', title: 'Os dados ficam só neste navegador (login com Google não configurado)' },
  synced: { icon: 'cloud', title: 'Tudo salvo no seu Google Drive' },
  syncing: { icon: 'refresh', title: 'Sincronizando com o Google Drive' },
  pending: { icon: 'cloud', title: 'Salvando no Google Drive…' },
  offline: { icon: 'offline', label: 'Offline', title: 'Sem internet. As alterações ficam neste aparelho e sobem quando a conexão voltar.' },
  reconnect: { icon: 'refresh', label: 'Reconectar', title: 'A sessão do Google expirou. Toque para reconectar.' },
  error: { icon: 'alert', label: 'Erro', title: 'Não consegui sincronizar. Toque para tentar de novo.' },
}

interface Props {
  view: View
  setView: (v: View) => void
  account: Account | null
  onSignOut: () => void
  onNew: () => void
  onProjects: () => void
  onAppearance: () => void
  onAi: () => void
}

export function Header({ view, setView, account, onSignOut, onNew, onProjects, onAppearance, onAi }: Props) {
  const { visibleProjects, projects, projectFilter, setProjectFilter, presentation, setPresentation, store, sync, undo, redo, canUndo, canRedo } =
    useApp()
  const [menu, setMenu] = useState(false)
  const [toast, setToast] = useState<string | null>(null)
  const flash = (text: string) => {
    setToast(text)
    window.setTimeout(() => setToast(null), 2600)
  }

  const startPresentation = () => {
    setMenu(false)
    if (!projects.some((p) => p.show_in_presentation)) {
      alert('Nenhum projeto está marcado para o modo foco. Marque pelo menos um em Projetos.')
      onProjects()
      return
    }
    setPresentation(true)
    flash(`Modo foco ligado: só tarefas dos projetos marcados`)
  }
  const item = (label: string, fn: () => void) => (
    <button
      onClick={() => {
        setMenu(false)
        fn()
      }}
    >
      {label}
    </button>
  )

  const s = SYNC[sync.status]
  const clickable = ['reconnect', 'error', 'synced'].includes(sync.status)

  return (
    <>
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
      <header className="topbar">
        <div className="brand">
          <span className="wordmark">Leblanc</span>
          {presentation && (
            <button
              className="focus-tag"
              title={`Modo foco: ${visibleProjects.map((p) => p.name).join(', ')}. Toque para sair.`}
              onClick={() => {
                setPresentation(false)
                flash('Modo foco desligado')
              }}
            >
              foco
            </button>
          )}
          <button
            className={`sync sync-${sync.status}`}
            title={sync.error ? `${s.title}\n${sync.error}` : s.title}
            aria-label={s.title}
            disabled={!clickable}
            onClick={() => void store.syncNow(true)}
          >
            <Icon name={s.icon} size={15} className={sync.status === 'syncing' ? 'spin' : undefined} />
            {s.label && <span>{s.label}</span>}
          </button>
        </div>

        <Glass as="nav" className="seg desktop-only" aria-label="Visões">
          {VIEWS.map((v) => (
            <button key={v.id} className={view === v.id ? 'on' : ''} onClick={() => setView(v.id)}>
              {v.label}
            </button>
          ))}
        </Glass>

        <div className="actions">
          <Glass className="pill undo-pill">
            <button className="icon-btn" onClick={() => void undo()} disabled={!canUndo} aria-label="Desfazer" title="Desfazer (Ctrl+Z)">
              <Icon name="undo" size={17} />
            </button>
            <button className="icon-btn" onClick={() => void redo()} disabled={!canRedo} aria-label="Refazer" title="Refazer (Ctrl+Shift+Z)">
              <Icon name="redo" size={17} />
            </button>
          </Glass>
          <Glass className="pill">
            <select value={projectFilter} onChange={(e) => setProjectFilter(e.target.value)} aria-label="Filtrar por projeto">
              <option value="todos">Todos</option>
              {visibleProjects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
              {!presentation && <option value="sem">Sem projeto</option>}
            </select>
          </Glass>
          <Glass accent as="button" className="pill new-btn desktop-only" onClick={onNew}>
            <Icon name="plus" size={16} /> Nova
          </Glass>
          <div className="menu-wrap">
            <Glass
              as="button"
              className="round"
              onClick={() => setMenu(!menu)}
              aria-label="Menu"
              aria-expanded={menu}
            >
              <Icon name="menu" />
            </Glass>
            {menu && (
              <>
                <div className="menu-scrim" onClick={() => setMenu(false)} />
                <div className="menu frost">
                  {item('Organizar com o Claude', onAi)}
                  {item('Projetos', onProjects)}
                  {!presentation && item('Modo foco', startPresentation)}
                  {presentation &&
                    item('Sair do modo foco', () => {
                      setPresentation(false)
                      flash('Modo foco desligado')
                    })}
                  {item('Aparência', onAppearance)}
                  {store.mode === 'demo' &&
                    item('Recomeçar demonstração', () => {
                      if (confirm('Apagar os dados de demonstração deste navegador e recomeçar?')) {
                        store.close(true)
                        location.reload()
                      }
                    })}
                  {account && (
                    <>
                      <div className="menu-info">{account.email}</div>
                      {item('Sair da conta', onSignOut)}
                    </>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </header>
    </>
  )
}

/** Barra de abas flutuante do celular + botão de nova tarefa. */
export function TabBar({ view, setView, onNew }: { view: View; setView: (v: View) => void; onNew: () => void }) {
  return (
    <div className="tabbar-wrap mobile-only">
      <Glass as="nav" className="tabbar" aria-label="Visões">
        {VIEWS.map((v) => (
          <button key={v.id} className={view === v.id ? 'on' : ''} onClick={() => setView(v.id)}>
            <Icon name={v.icon} size={22} />
            <span>{v.label}</span>
          </button>
        ))}
      </Glass>
      <Glass accent as="button" className="fab" onClick={onNew} aria-label="Nova tarefa">
        <Icon name="plus" size={26} />
      </Glass>
    </div>
  )
}
