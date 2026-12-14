/** In-memory stand-in for the few Supabase calls the Pronote code makes. Tests only. */
export function fakeDb(tables: Record<string, any[]>) {
  let seq = 0
  return {
    tables,
    from(name: string) {
      const where: ((r: any) => boolean)[] = []
      let act: (hits: any[]) => void = () => {}
      let cap = Infinity
      const all = () => (tables[name] ??= [])
      const run = () => {
        const hits = all().filter(r => where.every(f => f(r))).slice(0, cap)
        const data = structuredClone(hits)
        act(hits)
        return data
      }
      const cmp = (f: (a: any, b: any) => boolean) => (c: string, v: any) => { where.push(r => r[c] != null && f(r[c], v)); return q }
      const q: any = {
        select: () => q, order: () => q, limit: (n: number) => { cap = n; return q },
        eq: cmp((a, b) => a === b), gte: cmp((a, b) => a >= b), lte: cmp((a, b) => a <= b), gt: cmp((a, b) => a > b), lt: cmp((a, b) => a < b),
        in: (c: string, v: any[]) => { where.push(r => v.includes(r[c])); return q },
        is: (c: string, v: any) => { where.push(r => (r[c] ?? null) === v); return q },
        not: (c: string, _op: string, v: any) => { where.push(r => (r[c] ?? null) !== v); return q },
        update: (v: any) => { act = hits => hits.forEach(h => Object.assign(h, structuredClone(v))); return q },
        delete: () => { act = hits => { tables[name] = all().filter(r => !hits.includes(r)) }; return q },
        insert: (v: any) => {
          for (const row of [v].flat()) {
            if (row.sync_key && all().some(r => r.sync_key === row.sync_key)) return Promise.resolve({ data: null, error: { message: `duplicate key ${row.sync_key}` } })
            all().push({ id: `${name}-${++seq}`, ...structuredClone(row) })
          }
          return Promise.resolve({ data: null, error: null })
        },
        upsert: (v: any) => {
          const id = 'key' in v ? 'key' : 'class_name'
          const old = all().find(r => r[id] === v[id])
          if (old) Object.assign(old, v); else all().push({ ...v })
          return Promise.resolve({ data: null, error: null })
        },
        maybeSingle: async () => ({ data: run()[0] ?? null, error: null }),
        then: (ok: any, ko: any) => Promise.resolve({ data: run(), error: null }).then(ok, ko),
      }
      return q
    },
  } as any
}
