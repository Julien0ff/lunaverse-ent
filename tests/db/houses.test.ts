import { readFileSync } from 'node:fs'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { newProfile, startDb, type TestDb } from './harness'

const MIGRATION = path.resolve(__dirname, '../../supabase/migrations/20261206140000_houses_one_per_owner.sql')

let db: TestDb
beforeAll(async () => {
  db = await startDb()
  await db.pool.query(`CREATE TABLE houses (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), owner_id uuid REFERENCES profiles(id) ON DELETE CASCADE, house_type text)`)
})
afterAll(async () => { await db?.stop() })

const apply = () => db.pool.query(readFileSync(MIGRATION, 'utf8'))
const house = (owner: string) => db.pool.query(`INSERT INTO houses (owner_id, house_type) VALUES ($1, 'Maison')`, [owner])

describe('one house per owner', () => {
  it('stops with a clear message when owners already have several houses', async () => {
    const u = await newProfile(db.pool)
    await house(u); await house(u)
    await expect(apply()).rejects.toThrow(/plusieurs logements/)
    await db.pool.query(`DELETE FROM houses`)
  })

  it('refuses a second house for the same owner (double click on buy)', async () => {
    await apply()
    await apply() // idempotent
    const u = await newProfile(db.pool)
    await house(u)
    await expect(house(u)).rejects.toThrow(/houses_one_per_owner/)
  })
})
