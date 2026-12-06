import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { Pool } from 'pg'

const ROOT = path.resolve(__dirname, '../..')
export const MIGRATION = path.join(ROOT, 'supabase/migrations/20261206120000_money_functions.sql')

export interface TestDb {
  pool: Pool
  stop(): Promise<void>
  applyMigration(): Promise<void>
}

function docker(...args: string[]) {
  return execFileSync('docker', args, { encoding: 'utf8' }).trim()
}

/** Starts a throwaway postgres:17 container, loads the base schema and the money migration. */
export async function startDb(): Promise<TestDb> {
  const id = docker('run', '-d', '--rm', '-e', 'POSTGRES_PASSWORD=test', '-P', 'postgres:17')
  const port = docker('port', id, '5432/tcp').split('\n')[0].split(':').pop()!
  const pool = new Pool({ host: '127.0.0.1', port: Number(port), user: 'postgres', password: 'test', database: 'postgres', max: 12 })

  const deadline = Date.now() + 60_000
  for (;;) {
    try { await pool.query('SELECT 1'); break } catch (e) {
      if (Date.now() > deadline) throw e
      await new Promise(r => setTimeout(r, 500))
    }
  }

  const applyMigration = async () => { await pool.query(readFileSync(MIGRATION, 'utf8')) }
  await pool.query(readFileSync(path.join(__dirname, 'base-schema.sql'), 'utf8'))
  await applyMigration()

  return {
    pool,
    applyMigration,
    async stop() {
      await pool.end()
      try { docker('stop', id) } catch { /* already gone */ }
    },
  }
}

let seq = 0
/** Inserts a fresh profile and returns its id. */
export async function newProfile(pool: Pool, balance = 0, extra: Record<string, unknown> = {}) {
  seq++
  const cols = ['discord_id', 'username', 'balance', ...Object.keys(extra)]
  const vals = [`d${Date.now()}${seq}`, `user${seq}`, balance, ...Object.values(extra)]
  const ph = vals.map((_, i) => `$${i + 1}`).join(', ')
  const { rows } = await pool.query(`INSERT INTO profiles (${cols.join(', ')}) VALUES (${ph}) RETURNING id`, vals)
  return rows[0].id as string
}

export async function balanceOf(pool: Pool, id: string, wallet: 'balance' | 'dirty_balance' = 'balance') {
  const { rows } = await pool.query(`SELECT ${wallet} AS v FROM profiles WHERE id = $1`, [id])
  return Number(rows[0].v)
}
