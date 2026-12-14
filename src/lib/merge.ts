import type { Project, Task } from './types'

/** Registro de exclusão, para a exclusão chegar aos outros aparelhos. */
export interface Tombstone {
  id: string
  deleted_at: string
}

export interface Snapshot {
  version: 1
  projects: Project[]
  tasks: Task[]
  deleted: Tombstone[]
}

export const emptySnapshot = (): Snapshot => ({ version: 1, projects: [], tasks: [], deleted: [] })

/** Exclusões mais antigas que isso são esquecidas. */
const TOMBSTONE_TTL_MS = 90 * 24 * 60 * 60 * 1000

function mergeRows<T extends { id: string; updated_at: string }>(a: T[], b: T[], deleted: Map<string, string>): T[] {
  const byId = new Map<string, T>()
  for (const row of [...a, ...b]) {
    const cur = byId.get(row.id)
    if (!cur || row.updated_at > cur.updated_at) byId.set(row.id, row)
  }
  return [...byId.values()].filter((r) => {
    const del = deleted.get(r.id)
    // editado depois de excluído em outro aparelho: a edição vence
    return !del || r.updated_at > del
  })
}

/**
 * Junta duas cópias dos dados (a do aparelho e a do Drive).
 * Cada tarefa/projeto fica com a versão editada por último; exclusões valem
 * para tudo que foi editado antes delas.
 */
export function merge(a: Snapshot, b: Snapshot, now = Date.now()): Snapshot {
  const deleted = new Map<string, string>()
  for (const t of [...a.deleted, ...b.deleted]) {
    const cur = deleted.get(t.id)
    if (!cur || t.deleted_at > cur) deleted.set(t.id, t.deleted_at)
  }
  const limit = new Date(now - TOMBSTONE_TTL_MS).toISOString()
  return {
    version: 1,
    projects: mergeRows(a.projects, b.projects, deleted).sort((x, y) => x.id.localeCompare(y.id)),
    tasks: mergeRows(a.tasks, b.tasks, deleted).sort((x, y) => x.id.localeCompare(y.id)),
    deleted: [...deleted.entries()]
      .filter(([, at]) => at > limit)
      .map(([id, deleted_at]) => ({ id, deleted_at }))
      .sort((x, y) => x.id.localeCompare(y.id)),
  }
}

/** Comparação estável (as listas já saem ordenadas do merge). */
export const sameData = (a: Snapshot, b: Snapshot) => JSON.stringify(a) === JSON.stringify(b)
