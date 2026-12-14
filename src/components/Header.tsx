import { useState } from 'react'
import type { Account } from '../lib/account'
import type { SyncStatus } from '../lib/store'
import { useApp, type View } from '../state'

const ICON = `${import.meta.env.BASE_URL}icon.svg`

const VIEWS: { id: View; label: string }[] = [
  { id: 'semana', label: 'Semana' },
  { id: 'lista', label: 'Lista' },
  { id: 'status', label: 'Status' },
  { id: 'arquivo', label: 'Arquivo' },
]

const SYNC_TEXT: Record<SyncStatus, { label: string; title: string }> = {
  demo: { label: 'demonstração', title: 'Os dados ficam só neste navegador (o login com Google ainda não foi configurado)' },
  synced: { label: '✓ salvo', title: 'Tudo salvo no seu Google Drive' },
  syncing: { label: '⟳ sincronizando', title: 'Sincronizando com o Google Drive' },
  pending: { label: '• salvando', title: 'Há alterações para enviar ao Google Drive' },
  offline: { label: '⚡ offline', title: 'Sem internet. As alterações ficam guardadas neste aparelho e sobem quando a conexão voltar.' },
  reconnect: { label: '↻ reconectar', title: 'A sessão do Google expirou. Clique para reconectar e sincronizar.' },
  error: { label: '! erro ao sincronizar', title: 'Clique para tentar de novo' },
}

interface Props {
  view: View
  setView: (v: View) => void
  account: Account | null
  onSignOut: () => void
  onNew: () => void
  onProjects: () => void
}

export function Header({ view, setView, account, onSignOut, onNew, onProjects }: Props) {
  const { visibleProjects, projects, projectFilter, setProjectFilter, presentation, setPresentation, store, sync } =
    useApp()
  const [menu, setMenu] = useState(false)

  const startPresentation = () => {
    setMenu(false)
    if (!projects.some((p) => p.show_in_presentation)) {
      alert('Nenhum projeto está marcado para o modo apresentação. Marque pelo menos um em Projetos.')
      onProjects()
      return
    }
    setPresentation(true)
  }

  const syncText = SYNC_TEXT[sync.status]
  const clickable = sync.status === 'reconnect' || sync.status === 'error' || sync.status === 'synced'

  return (
    <>
      {presentation && (
        <div className="presentation-bar">
          <span>Modo apresentação · mostrando só: {visibleProjects.map((p) => p.name).join(', ')}</span>
          <button className="btn small" onClick={() => setPresentation(false)}>
            Sair
          </button>
        </div>
      )}
      <header className="topbar">
        <div className="brand">
          <img src={ICON} alt="" width={28} height={28} />
          <span>Tarefas</span>
          <button
            className={`sync sync-${sync.status}`}
            title={sync.error ? `${syncText.title}\n${sync.error}` : syncText.title}
            disabled={!clickable}
            onClick={() => void store.syncNow(true)}
          >
            {syncText.label}
          </button>
        </div>

        <nav className="views" aria-label="Visões">
          {VIEWS.map((v) => (
            <button key={v.id} className={view === v.id ? 'on' : ''} onClick={() => setView(v.id)}>
              {v.label}
            </button>
          ))}
        </nav>

        <div className="actions">
          <select value={projectFilter} onChange={(e) => setProjectFilter(e.target.value)} aria-label="Filtrar por projeto">
            <option value="todos">Todos os projetos</option>
            {visibleProjects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
            {!presentation && <option value="sem">Sem projeto</option>}
          </select>
          <button className="btn primary" onClick={onNew}>
            + Nova
          </button>
          <div className="menu-wrap">
            <button className="icon-btn" onClick={() => setMenu(!menu)} aria-label="Menu" aria-expanded={menu}>
              ☰
            </button>
            {menu && (
              <div className="menu" onMouseLeave={() => setMenu(false)}>
                {!presentation && (
                  <>
                    <button
                      onClick={() => {
                        setMenu(false)
                        onProjects()
                      }}
                    >
                      Projetos
                    </button>
                    <button onClick={startPresentation}>Modo apresentação</button>
                  </>
                )}
                {presentation && <button onClick={() => setPresentation(false)}>Sair do modo apresentação</button>}
                {store.mode === 'demo' && !presentation && (
                  <button
                    onClick={() => {
                      if (confirm('Apagar os dados de demonstração deste navegador e recomeçar?')) {
                        store.close(true)
                        location.reload()
                      }
                    }}
                  >
                    Recomeçar demonstração
                  </button>
                )}
                {account && !presentation && (
                  <>
                    <div className="menu-info">{account.email}</div>
                    <button
                      onClick={() => {
                        setMenu(false)
                        onSignOut()
                      }}
                    >
                      Sair da conta
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      </header>
    </>
  )
}
