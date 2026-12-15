import { useState } from 'react'
import { newProject } from '../lib/types'
import { useApp } from '../state'
import { Icon } from './Icon'
import { Modal } from './Modal'

export const COLORS = ['#0ea5e9', '#6366f1', '#a855f7', '#ec4899', '#ef4444', '#f97316', '#eab308', '#22c55e', '#14b8a6', '#64748b']

export function ProjectsDialog({ onClose }: { onClose: () => void }) {
  const { projects, tasks, saveProject, patchProject, deleteProject } = useApp()
  const [name, setName] = useState('')

  const add = () => {
    const n = name.trim()
    if (!n) return
    void saveProject(
      newProject({ name: n, color: COLORS[projects.length % COLORS.length], position: projects.length }),
    )
    setName('')
  }

  const remove = (id: string, projectName: string) => {
    const count = tasks.filter((t) => t.project_id === id).length
    const msg = count
      ? `Excluir o projeto "${projectName}"? As ${count} tarefa(s) dele continuam existindo, mas ficam sem projeto.`
      : `Excluir o projeto "${projectName}"?`
    if (confirm(msg)) void deleteProject(id)
  }

  return (
    <Modal title="Projetos" onClose={onClose}>
      <p className="hint">
        Marque <b>Foco</b> nos projetos que devem aparecer no modo foco (por exemplo, só o trabalho). Nesse modo, as
        tarefas dos outros projetos ficam escondidas; o resto do app continua igual.
      </p>
      <ul className="projects">
        {projects.map((p) => (
          <li key={p.id}>
            <input
              type="color"
              value={p.color}
              aria-label="Cor"
              onChange={(e) => void patchProject(p.id, { color: e.target.value })}
            />
            <input
              defaultValue={p.name}
              aria-label="Nome do projeto"
              onBlur={(e) => {
                const v = e.target.value.trim()
                if (v && v !== p.name) void patchProject(p.id, { name: v })
              }}
            />
            <label className="inline" title="Aparece no modo foco">
              <input
                type="checkbox"
                checked={p.show_in_presentation}
                onChange={(e) => void patchProject(p.id, { show_in_presentation: e.target.checked })}
              />
              Foco
            </label>
            <button className="icon-btn" title="Excluir projeto" onClick={() => remove(p.id, p.name)}>
              <Icon name="close" size={16} />
            </button>
          </li>
        ))}
      </ul>
      <div className="row">
        <input
          value={name}
          placeholder="Novo projeto"
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && add()}
        />
        <button className="btn primary" onClick={add}>
          Adicionar
        </button>
      </div>
    </Modal>
  )
}
