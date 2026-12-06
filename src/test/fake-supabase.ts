/**
 * Minimal chainable stand-in for a Supabase client, for route tests.
 * Every query ends in one call to `handler(call)`, whose return value is the
 * `{ data, error, count }` the route sees. All calls are recorded in `calls`.
 */
export interface FakeCall {
  table: string
  op: 'select' | 'insert' | 'update' | 'upsert' | 'delete'
  payload?: unknown
  filters: [string, ...unknown[]][]
}

type Result = { data?: unknown; error?: unknown; count?: number | null }

export function fakeSupabase(handler: (call: FakeCall) => Result | undefined, user: { id: string } | null = { id: 'u1' }) {
  const calls: FakeCall[] = []
  const client = {
    auth: { getUser: async () => ({ data: { user }, error: null }) },
    from(table: string) {
      const call: FakeCall = { table, op: 'select', filters: [] }
      const run = () => {
        if (!calls.includes(call)) calls.push(call)
        const r = handler(call) || {}
        return { data: r.data ?? null, error: r.error ?? null, count: r.count ?? null }
      }
      const chain: any = {
        select: () => chain,
        insert: (p: unknown) => { call.op = 'insert'; call.payload = p; return chain },
        update: (p: unknown) => { call.op = 'update'; call.payload = p; return chain },
        upsert: (p: unknown) => { call.op = 'upsert'; call.payload = p; return chain },
        delete: () => { call.op = 'delete'; return chain },
        single: async () => run(),
        maybeSingle: async () => run(),
        then: (resolve: any, reject: any) => Promise.resolve(run()).then(resolve, reject),
      }
      for (const f of ['eq', 'neq', 'in', 'lt', 'lte', 'gt', 'gte', 'or', 'is', 'like', 'order', 'limit']) {
        chain[f] = (...args: unknown[]) => { call.filters.push([f, ...args]); return chain }
      }
      return chain
    },
  }
  return { client, calls }
}
