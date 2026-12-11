import { useState } from 'react'
import { resetDemo, store, supabase } from '../lib/store'
import { useApp, type View } from '../state'

const VIEWS: { id: View; label: string }[] = [
  { id: 'semana', label: 'Semana' },
  { id: 'lista', label: 'Lista' },
  { id: 'status', label: 'Status' },
  { id: 'arquivo', label: 'Arquivo' },
]

interface Props {
  view: View
  setView: (v: View) => void
  onNew: () => void
  onProjects: () => void
}

export function Header({ view, setView, onNew, onProjects }: Props) {
  const { visibleProjects, projects, projectFilter, setProjectFilter, presentation, setPresentation } = useApp()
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

  return (
    <>
      {presentation && (
        <div className="presentation-bar">
          <span>
            Modo apresentação · mostrando só: {visibleProjects.map((p) => p.name).join(', ')}
          </span>
          <button className="btn small" onClick={() => setPresentation(false)}>
            Sair
          </button>
        </div>
      )}
      <header className="topbar">
        <div className="brand">
          <img src="/icon.svg" alt="" width={28} height={28} />
          <span>Tarefas</span>
          {store.mode === 'local' && (
            <span className="tag" title="Os dados ficam só neste navegador até configurar o Supabase">
              demonstração
            </span>
          )}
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
                {store.mode === 'local' && !presentation && (
                  <button
                    onClick={() => {
                      if (confirm('Apagar os dados de demonstração deste navegador e recomeçar?')) {
                        resetDemo()
                        location.reload()
                      }
                    }}
                  >
                    Recomeçar demonstração
                  </button>
                )}
                {supabase && !presentation && <button onClick={() => void supabase!.auth.signOut()}>Sair da conta</button>}
              </div>
            )}
          </div>
        </div>
      </header>
    </>
  )
}
