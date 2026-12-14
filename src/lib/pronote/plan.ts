/** Compares what the ENT holds with what Pronote just gave. Pure. */
export interface Change<T> { id: string; before: T; after: T }
export interface Plan<T> { insert: T[]; update: Change<T>[]; remove: string[] }

type Keyed = { sync_key?: string | null }

export function planSync<T extends Keyed>(
  existing: (T & { id: string })[],
  incoming: T[],
  /** Same for an item before and after an edit: lets an edited item keep its id. */
  looseKey: (item: T) => string,
  fields: (keyof T)[],
): Plan<T> {
  const left = new Map(existing.map(e => [e.id, e]))
  const pairs: [T & { id: string }, T][] = []
  const unmatched: T[] = []
  const byKey = new Map(existing.filter(e => e.sync_key).map(e => [e.sync_key, e]))
  for (const item of incoming) {
    const match = byKey.get(item.sync_key)
    if (match) { pairs.push([match, item]); left.delete(match.id) } else unmatched.push(item)
  }

  const insert: T[] = []
  for (const item of unmatched) {
    const key = looseKey(item)
    const candidates = Array.from(left.values()).filter(e => looseKey(e) === key)
    if (candidates.length === 1 && unmatched.filter(u => looseKey(u) === key).length === 1) {
      pairs.push([candidates[0], item]); left.delete(candidates[0].id)
    } else insert.push(item)
  }

  const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)
  return {
    insert,
    update: pairs.filter(([a, b]) => fields.some(f => !same(a[f], b[f]))).map(([before, after]) => ({ id: before.id, before, after })),
    remove: Array.from(left.keys()),
  }
}
