import { readFileSync } from 'node:fs'
import path from 'node:path'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { newProfile, startDb, type TestDb } from './harness'

const MIGRATION = path.resolve(__dirname, '../../supabase/migrations/20261214120000_delete_departed_members.sql')
let db: TestDb
const q = async (sql: string, v: unknown[] = []) => (await db.pool.query(sql, v)).rows
const count = async (t: string) => Number((await q(`SELECT count(*) AS n FROM ${t}`))[0].n)

beforeAll(async () => {
  db = await startDb()
  await db.pool.query(`
    CREATE TABLE posts (id serial, user_id uuid REFERENCES profiles(id) ON DELETE CASCADE);
    CREATE TABLE absences (id serial, user_id uuid REFERENCES profiles(id) ON DELETE CASCADE, processed_by uuid REFERENCES profiles(id));
    CREATE TABLE strict_link (id serial, who uuid NOT NULL REFERENCES profiles(id));
    CREATE TABLE taxes (id serial, user_id uuid);
    CREATE TABLE inscriptions (id serial, discord_id text);
    CREATE TABLE interviews (id serial, candidate_discord_id varchar);`)
  const sql = readFileSync(MIGRATION, 'utf8')
  await db.pool.query(sql)
  await db.pool.query(sql) // idempotent
})
afterAll(async () => { await db?.stop() })

const del = async (id: string) => (await q(`SELECT delete_departed_member($1) AS ok`, [id]))[0].ok
const left = (id: string, days: number) => q(`UPDATE profiles SET left_at = now() - make_interval(days => $2) WHERE id = $1`, [id, days])

it('refuses a present member and a departure under 14 days', async () => {
  const u = await newProfile(db.pool)
  expect(await del(u)).toBe(false)
  await left(u, 13)
  expect(await del(u)).toBe(false)
  expect(await q(`SELECT 1 FROM profiles WHERE id = $1`, [u])).toHaveLength(1)
})

it('deletes everything about the departed member and nothing about the others', async () => {
  const gone = await newProfile(db.pool), stays = await newProfile(db.pool)
  const [{ discord_id }] = await q(`SELECT discord_id FROM profiles WHERE id = $1`, [gone])
  for (const u of [gone, stays]) await q(`INSERT INTO posts (user_id) VALUES ($1)`, [u])
  await q(`INSERT INTO absences (user_id, processed_by) VALUES ($1, $2)`, [stays, gone])
  await q(`INSERT INTO strict_link (who) VALUES ($1), ($2)`, [gone, stays])
  await q(`INSERT INTO taxes (user_id) VALUES ($1), ($2)`, [gone, stays])
  await q(`INSERT INTO inscriptions (discord_id) VALUES ($1), ('other')`, [discord_id])
  await q(`INSERT INTO interviews (candidate_discord_id) VALUES ($1), ('other')`, [discord_id])
  await left(gone, 14)

  expect(await del(gone)).toBe(true)
  expect(await q(`SELECT 1 FROM profiles WHERE id = $1`, [gone])).toHaveLength(0)
  expect(await q(`SELECT user_id FROM posts`)).toEqual([{ user_id: stays }])
  expect(await q(`SELECT user_id, processed_by FROM absences`)).toEqual([{ user_id: stays, processed_by: null }])
  for (const t of ['taxes', 'strict_link', 'inscriptions', 'interviews']) expect(await count(t)).toBe(1)
  expect(await del(gone)).toBe(false)
})

it('cannot be called by site users', async () => {
  const c = await db.pool.connect()
  try {
    await c.query('SET ROLE authenticated')
    await expect(c.query(`SELECT delete_departed_member(gen_random_uuid())`)).rejects.toThrow(/permission denied/)
  } finally { await c.query('RESET ROLE'); c.release() }
})
