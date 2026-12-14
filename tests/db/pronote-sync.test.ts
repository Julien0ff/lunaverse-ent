import { readFileSync } from 'node:fs'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { startDb, type TestDb } from './harness'

const sql = (f: string) => readFileSync(path.resolve(__dirname, '../../supabase', f), 'utf8')
let db: TestDb
const as = async (role: string, q: string) => {
  const c = await db.pool.connect()
  try { await c.query(`SET ROLE ${role}`); return await c.query(q) } finally { await c.query('RESET ROLE'); c.release() }
}

beforeAll(async () => {
  db = await startDb()
  const q = (s: string) => db.pool.query(s)
  for (const role of ['anon', 'authenticated', 'service_role']) {
    await q(`DO $$ BEGIN CREATE ROLE ${role} ${role === 'service_role' ? 'BYPASSRLS' : ''}; EXCEPTION WHEN duplicate_object THEN NULL; END $$`)
    await q(`GRANT USAGE ON SCHEMA public TO ${role}`)
  }
  await q('ALTER ROLE service_role BYPASSRLS') // as on Supabase; the base schema creates it without
  await q(`ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role`)
  await q(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"; CREATE SCHEMA IF NOT EXISTS auth`)
  await q(`CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS 'SELECT NULL::uuid'; GRANT USAGE ON SCHEMA auth TO PUBLIC`)
  await q(`CREATE TABLE IF NOT EXISTS server_settings (key text PRIMARY KEY, value jsonb, updated_at timestamptz)`)
  await q(`CREATE TABLE IF NOT EXISTS roles (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text)`)
  await q(`CREATE TABLE IF NOT EXISTS user_roles (user_id uuid, role_id uuid); GRANT SELECT ON roles, user_roles TO anon, authenticated`)
  await q(sql('legacy/supabase_migration_v28_timetable_and_homework.sql'))
  await q(`INSERT INTO server_settings (key, value) VALUES ('pronote_credentials', '{"token":"x"}'), ('rp_classes', '[]')`)
  await q(`INSERT INTO timetable_courses (target_class, subject, day_of_week, start_time, end_time) VALUES ('3GA', 'SVT', 6, '14:00', '15:00')`)
  await q(sql('migrations/20261214210000_pronote_sync.sql'))
  await q(sql('migrations/20261214210000_pronote_sync.sql')) // idempotent
})
afterAll(async () => { await db?.stop() })

describe('pronote sync migration', () => {
  it('keeps existing courses, as weekly ones, and drops the former token', async () => {
    expect((await db.pool.query('SELECT subject, course_date, group_names FROM timetable_courses')).rows).toEqual([{ subject: 'SVT', course_date: null, group_names: [] }])
    expect((await db.pool.query('SELECT key FROM server_settings')).rows).toEqual([{ key: 'rp_classes' }])
  })

  it('hides accounts and timetable from direct reads, not from the service role', async () => {
    for (const role of ['anon', 'authenticated']) {
      await expect(as(role, 'SELECT * FROM pronote_accounts')).rejects.toThrow(/permission denied/)
      expect((await as(role, 'SELECT * FROM timetable_courses')).rowCount).toBe(0)
    }
    expect((await as('service_role', 'SELECT * FROM timetable_courses')).rowCount).toBe(1)
    expect((await as('service_role', 'SELECT * FROM pronote_accounts')).rowCount).toBe(0)
  })

  it('refuses the same synced course twice', async () => {
    const add = `INSERT INTO timetable_courses (target_class, subject, day_of_week, start_time, end_time, sync_key) VALUES ('3GA', 'X', 6, '14:00', '15:00', 'k')`
    await db.pool.query(add)
    await expect(db.pool.query(add)).rejects.toThrow(/duplicate key/)
  })
})
