import { readFileSync } from 'node:fs'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { startDb, type TestDb } from './harness'

const MIGRATION = path.resolve(__dirname, '../../supabase/migrations/20261214150000_pronote_credentials_delivery.sql')

let db: TestDb
const as = async (role: string, sql: string) => {
  const c = await db.pool.connect()
  try { await c.query(`SET ROLE ${role}`); return await c.query(sql) } finally { await c.query('RESET ROLE'); c.release() }
}
beforeAll(async () => {
  db = await startDb()
  for (const role of ['anon', 'authenticated', 'service_role']) {
    await db.pool.query(`DO $$ BEGIN CREATE ROLE ${role} ${role === 'service_role' ? 'BYPASSRLS' : ''}; EXCEPTION WHEN duplicate_object THEN NULL; END $$`)
    await db.pool.query(`GRANT USAGE ON SCHEMA public TO ${role}`)
  }
  // Like Supabase: new tables are open to everyone by default.
  await db.pool.query(`ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role`)
  await db.pool.query(`CREATE TABLE IF NOT EXISTS inscriptions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), discord_id text)`)
  const sql = readFileSync(MIGRATION, 'utf8')
  await db.pool.query(sql)
  await db.pool.query(sql) // idempotent
})
afterAll(async () => { await db?.stop() })

describe('pronote_credentials_delivery', () => {
  it('is out of reach of visitors and signed-in members, not of the service role', async () => {
    for (const role of ['anon', 'authenticated']) await expect(as(role, 'SELECT * FROM pronote_credentials_delivery')).rejects.toThrow(/permission denied/)
    expect((await as('service_role', 'SELECT * FROM pronote_credentials_delivery')).rowCount).toBe(0)
  })

  it('goes away with the enrolment', async () => {
    const { rows } = await db.pool.query(`INSERT INTO inscriptions (discord_id) VALUES ('d') RETURNING id`)
    await db.pool.query(`INSERT INTO pronote_credentials_delivery VALUES ($1, 'l', 'x', now())`, [rows[0].id])
    await db.pool.query(`DELETE FROM inscriptions WHERE id = $1`, [rows[0].id])
    expect((await db.pool.query('SELECT * FROM pronote_credentials_delivery')).rowCount).toBe(0)
  })
})
