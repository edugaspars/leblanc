import { useCallback, useEffect, useState } from 'react'
import { AiDialog, AiPreview } from './components/AiDialog'
import { AppearanceDialog } from './components/AppearanceDialog'
import { Header, TabBar } from './components/Header'
import { Icon } from './components/Icon'
import { Login } from './components/Login'
import { ProjectsDialog } from './components/ProjectsDialog'
import { TaskEditor } from './components/TaskEditor'
import { HASH_KEY, captureLinkPayload, takePendingPayload } from './lib/ai'
import { savedAccount, signOut, type Account } from './lib/account'
import { CLIENT_ID } from './lib/google'
import { createDemoStore, createDriveStore, type DataStore } from './lib/store'
import { newTask, type Task } from './lib/types'
import { AppProvider, useApp, type View } from './state'
import { ArchiveView } from './views/ArchiveView'
import { GlassCanvas } from './components/GlassCanvas'
import { ListView } from './views/ListView'
import { MonthView } from './views/MonthView'
import { StatusView } from './views/StatusView'
import { WeekView } from './views/WeekView'

export default function App() {
  const [account, setAccount] = useState<Account | null>(() => (CLIENT_ID ? savedAccount() : null))
  const [store, setStore] = useState<DataStore | null>(null)

  useEffect(() => {
    if (!CLIENT_ID) {
      setStore(createDemoStore())
      return
    }
    if (!account) {
      setStore(null)
      return
    }
    const s = createDriveStore(account.email)
    setStore(s)
    return () => s.close(false)
  }, [account])

  const logout = useCallback(async () => {
    if (store?.hasUnsyncedChanges()) {
      const ok = confirm(
        'Há alterações que ainda não foram salvas no Google Drive (sem internet?). Se sair agora, elas serão perdidas. Sair mesmo assim?',
      )
      if (!ok) return
    }
    store?.close(true)
    await signOut()
    setAccount(null)
  }, [store])

  if (CLIENT_ID && !account) return <Login onSignedIn={setAccount} />
  if (!store) return <div className="loading">Carregando…</div>

  return (
    <AppProvider key={account?.email ?? 'demo'} store={store}>
      <Main account={account} onSignOut={() => void logout()} />
    </AppProvider>
  )
}

function Main({ account, onSignOut }: { account: Account | null; onSignOut: () => void }) {
  const { loading, error, dismissError, projectFilter, presentation, visibleProjects, undo, redo } = useApp()
  const [view, setView] = useState<View>(() => (localStorage.getItem('visao') as View) || 'semana')
  const [editing, setEditing] = useState<{ task: Task; isNew: boolean } | null>(null)
  const [projectsOpen, setProjectsOpen] = useState(false)
  const [appearanceOpen, setAppearanceOpen] = useState(false)
  const [aiOpen, setAiOpen] = useState(false)
  const [aiPreview, setAiPreview] = useState<string | null>(null)

  // mudanças vindas de um link do Claude (…#ia=…), inclusive com o app já aberto
  useEffect(() => {
    if (loading) return
    const check = () => {
      captureLinkPayload()
      const pending = takePendingPayload()
      if (pending) {
        setAiOpen(false)
        setEditing(null)
        setAiPreview(pending)
      }
    }
    check()
    const onHash = () => location.hash.startsWith(`#${HASH_KEY}=`) && check()
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [loading])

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

  // atalhos: Ctrl+Z desfaz, Ctrl+Shift+Z (ou Ctrl+Y) refaz — fora de campos de texto, onde vale o desfazer do próprio campo
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || /input|textarea|select/i.test((e.target as HTMLElement).tagName)) return
      const k = e.key.toLowerCase()
      if (k === 'z' && !e.shiftKey) {
        e.preventDefault()
        void undo()
      } else if ((k === 'z' && e.shiftKey) || k === 'y') {
        e.preventDefault()
        void redo()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [undo, redo])

  // atalho: tecla N cria tarefa
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement
      if (editing || projectsOpen || appearanceOpen || aiOpen || aiPreview || /input|textarea|select/i.test(el.tagName)) return
      if (e.key === 'n' && !e.ctrlKey && !e.metaKey) {
        e.preventDefault()
        newTaskWith()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [editing, projectsOpen, appearanceOpen, aiOpen, aiPreview, newTaskWith])

  return (
    <div className="app">
      <GlassCanvas />
      <Header
        view={view}
        setView={setView}
        account={account}
        onSignOut={onSignOut}
        onNew={() => newTaskWith()}
        onProjects={() => setProjectsOpen(true)}
        onAppearance={() => setAppearanceOpen(true)}
        onAi={() => setAiOpen(true)}
      />
      {error && (
        <div className="error-bar" role="alert">
          <span>Não consegui salvar: {error}</span>
          <button className="icon-btn" onClick={dismissError} aria-label="Fechar">
            <Icon name="close" size={16} />
          </button>
        </div>
      )}
      <main>
        {loading ? (
          <div className="loading">Carregando tarefas…</div>
        ) : view === 'semana' ? (
          <WeekView onOpen={openTask} onNew={newTaskWith} />
        ) : view === 'mes' ? (
          <MonthView onOpen={openTask} onNew={newTaskWith} />
        ) : view === 'lista' ? (
          <ListView onOpen={openTask} />
        ) : view === 'status' ? (
          <StatusView onOpen={openTask} onNew={newTaskWith} />
        ) : (
          <ArchiveView onOpen={openTask} />
        )}
      </main>
      <TabBar view={view} setView={setView} onNew={() => newTaskWith()} />
      {editing && (
        <TaskEditor
          key={editing.task.id}
          task={editing.task}
          isNew={editing.isNew}
          onClose={() => setEditing(null)}
        />
      )}
      {projectsOpen && <ProjectsDialog onClose={() => setProjectsOpen(false)} />}
      {appearanceOpen && <AppearanceDialog onClose={() => setAppearanceOpen(false)} />}
      {aiOpen && (
        <AiDialog
          onClose={() => setAiOpen(false)}
          onPreview={(text) => {
            setAiOpen(false)
            setAiPreview(text)
          }}
        />
      )}
      {aiPreview && <AiPreview key={aiPreview} text={aiPreview} onClose={() => setAiPreview(null)} />}
    </div>
  )
}
