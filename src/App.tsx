import { useCallback, useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { Header } from './components/Header'
import { Login } from './components/Login'
import { ProjectsDialog } from './components/ProjectsDialog'
import { TaskEditor } from './components/TaskEditor'
import { supabase } from './lib/store'
import { newTask, type Task } from './lib/types'
import { AppProvider, useApp, type View } from './state'
import { ArchiveView } from './views/ArchiveView'
import { ListView } from './views/ListView'
import { StatusView } from './views/StatusView'
import { WeekView } from './views/WeekView'

/** Erro devolvido pelo login (por exemplo, e-mail fora da lista permitida). */
function readAuthError(): string | null {
  const params = new URLSearchParams(window.location.hash.slice(1) || window.location.search)
  const desc = params.get('error_description')
  if (!desc) return null
  history.replaceState(null, '', window.location.pathname)
  if (/database error/i.test(desc)) return 'Esta conta Google não tem acesso a este app.'
  return desc
}

export default function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [checking, setChecking] = useState(!!supabase)
  const [authError] = useState(readAuthError)

  useEffect(() => {
    if (!supabase) return
    void supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setChecking(false)
    })
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])

  if (checking) return <div className="loading">Carregando…</div>
  if (supabase && !session) return <Login error={authError} />

  return (
    <AppProvider>
      <Main />
    </AppProvider>
  )
}

function Main() {
  const { loading, error, dismissError, projectFilter, presentation, visibleProjects } = useApp()
  const [view, setView] = useState<View>(() => (localStorage.getItem('visao') as View) || 'semana')
  const [editing, setEditing] = useState<{ task: Task; isNew: boolean } | null>(null)
  const [projectsOpen, setProjectsOpen] = useState(false)

  useEffect(() => localStorage.setItem('visao', view), [view])

  const openTask = useCallback((task: Task) => setEditing({ task, isNew: false }), [])
  const newTaskWith = useCallback(
    (fields: Partial<Task> = {}) => {
      const project_id =
        projectFilter !== 'todos' && projectFilter !== 'sem'
          ? projectFilter
          : presentation
            ? (visibleProjects[0]?.id ?? null)
            : null
      setEditing({ task: newTask({ project_id, ...fields }), isNew: true })
    },
    [projectFilter, presentation, visibleProjects],
  )

  // atalho: tecla N cria tarefa
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement
      if (editing || projectsOpen || /input|textarea|select/i.test(el.tagName)) return
      if (e.key === 'n' && !e.ctrlKey && !e.metaKey) {
        e.preventDefault()
        newTaskWith()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [editing, projectsOpen, newTaskWith])

  return (
    <div className="app">
      <Header view={view} setView={setView} onNew={() => newTaskWith()} onProjects={() => setProjectsOpen(true)} />
      {error && (
        <div className="error-bar" role="alert">
          <span>Não consegui salvar: {error}</span>
          <button className="icon-btn" onClick={dismissError} aria-label="Fechar">
            ✕
          </button>
        </div>
      )}
      <main>
        {loading ? (
          <div className="loading">Carregando tarefas…</div>
        ) : view === 'semana' ? (
          <WeekView onOpen={openTask} onNew={newTaskWith} />
        ) : view === 'lista' ? (
          <ListView onOpen={openTask} />
        ) : view === 'status' ? (
          <StatusView onOpen={openTask} onNew={newTaskWith} />
        ) : (
          <ArchiveView onOpen={openTask} />
        )}
      </main>
      <button className="fab" onClick={() => newTaskWith()} aria-label="Nova tarefa">
        +
      </button>
      {editing && (
        <TaskEditor
          key={editing.task.id}
          task={editing.task}
          isNew={editing.isNew}
          onClose={() => setEditing(null)}
        />
      )}
      {projectsOpen && <ProjectsDialog onClose={() => setProjectsOpen(false)} />}
    </div>
  )
}
