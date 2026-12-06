import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { balanceOf, newProfile, startDb, type TestDb } from './harness'

let db: TestDb
beforeAll(async () => { db = await startDb() })
afterAll(async () => { await db?.stop() })

const q = (sql: string, params: unknown[] = []) => db.pool.query(sql, params)
const one = async (sql: string, params: unknown[] = []) => Number(Object.values((await q(sql, params)).rows[0])[0])
const txsOf = async (id: string) =>
  (await q(`SELECT * FROM transactions WHERE from_user_id = $1 OR to_user_id = $1 ORDER BY created_at`, [id])).rows

describe('money functions', () => {
  it('credit adds to balance and logs a transaction', async () => {
    const u = await newProfile(db.pool, 100)
    expect(await one(`SELECT money_credit($1, 50, 'daily', 'Daily')`, [u])).toBe(150)
    const txs = await txsOf(u)
    expect(txs).toHaveLength(1)
    expect(txs[0]).toMatchObject({ to_user_id: u, from_user_id: null, type: 'daily', wallet: 'main' })
    expect(Number(txs[0].amount)).toBe(50)
    expect(Number(txs[0].balance_after)).toBe(150)
  })

  it('debit refuses insufficient funds', async () => {
    const u = await newProfile(db.pool, 10)
    await expect(q(`SELECT money_debit($1, 20, 'shop', 'Achat')`, [u])).rejects.toThrow(/INSUFFICIENT_FUNDS/)
    expect(await balanceOf(db.pool, u)).toBe(10)
    expect(await txsOf(u)).toHaveLength(0)
  })

  it('debit may go negative when allowed', async () => {
    const u = await newProfile(db.pool, 10)
    expect(await one(`SELECT money_debit($1, 30, 'rent', 'Loyer', 'main', '{}', true)`, [u])).toBe(-20)
    const [tx] = await txsOf(u)
    expect(tx).toMatchObject({ from_user_id: u, to_user_id: null, type: 'rent' })
  })

  it('rejects invalid amounts', async () => {
    const u = await newProfile(db.pool, 100)
    for (const amount of [0, -5, 1000000001]) {
      await expect(q(`SELECT money_credit($1, $2, 'admin', 'x')`, [u, amount])).rejects.toThrow(/INVALID_AMOUNT/)
    }
    expect(await one(`SELECT money_credit($1, 0.005, 'admin', 'x')`, [u])).toBe(100.01)
  })

  it('rejects unknown kind and wallet', async () => {
    const u = await newProfile(db.pool, 100)
    await expect(q(`SELECT money_credit($1, 5, 'lottery', 'x')`, [u])).rejects.toThrow(/INVALID_KIND/)
    await expect(q(`SELECT money_credit($1, 5, 'admin', 'x', 'savings')`, [u])).rejects.toThrow(/INVALID_WALLET/)
  })

  it('rejects unknown profile', async () => {
    await expect(q(`SELECT money_credit(gen_random_uuid(), 5, 'admin', 'x')`)).rejects.toThrow(/PROFILE_NOT_FOUND/)
  })

  it('transfer moves money atomically', async () => {
    const a = await newProfile(db.pool, 100)
    const b = await newProfile(db.pool, 0)
    expect(await one(`SELECT money_transfer($1, $2, 40, 'Merci')`, [a, b])).toBe(60)
    expect(await balanceOf(db.pool, b)).toBe(40)
    const txs = await txsOf(a)
    expect(txs).toHaveLength(1)
    expect(txs[0]).toMatchObject({ from_user_id: a, to_user_id: b, type: 'transfer' })
  })

  it('transfer to self is refused', async () => {
    const a = await newProfile(db.pool, 100)
    await expect(q(`SELECT money_transfer($1, $1, 10, 'x')`, [a])).rejects.toThrow(/SELF_TRANSFER/)
  })

  it('transfer to unknown profile is refused without debiting', async () => {
    const a = await newProfile(db.pool, 100)
    await expect(q(`SELECT money_transfer($1, gen_random_uuid(), 10, 'x')`, [a])).rejects.toThrow(/PROFILE_NOT_FOUND/)
    expect(await balanceOf(db.pool, a)).toBe(100)
  })

  it('transfer refuses insufficient funds', async () => {
    const a = await newProfile(db.pool, 5)
    const b = await newProfile(db.pool, 0)
    await expect(q(`SELECT money_transfer($1, $2, 10, 'x')`, [a, b])).rejects.toThrow(/INSUFFICIENT_FUNDS/)
    expect(await balanceOf(db.pool, b)).toBe(0)
  })

  it('dirty wallet is independent', async () => {
    const u = await newProfile(db.pool, 100)
    expect(await one(`SELECT money_credit($1, 30, 'casino', 'Gain', 'dirty')`, [u])).toBe(30)
    expect(await balanceOf(db.pool, u, 'dirty_balance')).toBe(30)
    expect(await balanceOf(db.pool, u)).toBe(100)
  })

  it('concurrent debits never overdraw', async () => {
    const u = await newProfile(db.pool, 100)
    const results = await Promise.allSettled(
      Array.from({ length: 100 }, () => q(`SELECT money_debit($1, 5, 'shop', 'x')`, [u])),
    )
    expect(results.filter(r => r.status === 'fulfilled')).toHaveLength(20)
    expect(await balanceOf(db.pool, u)).toBe(0)
    expect(await txsOf(u)).toHaveLength(20)
  })

  it('concurrent opposite transfers do not deadlock', async () => {
    const a = await newProfile(db.pool, 1000)
    const b = await newProfile(db.pool, 1000)
    await Promise.all(Array.from({ length: 40 }, (_, i) =>
      i % 2 ? q(`SELECT money_transfer($1, $2, 1, 'x')`, [a, b]) : q(`SELECT money_transfer($1, $2, 1, 'x')`, [b, a])))
    expect(await balanceOf(db.pool, a) + await balanceOf(db.pool, b)).toBe(2000)
  })

  it('daily can be claimed once', async () => {
    const u = await newProfile(db.pool, 0)
    const results = await Promise.allSettled(
      Array.from({ length: 10 }, () => q(`SELECT money_claim_daily($1, 25)`, [u])),
    )
    const rejected = results.filter((r): r is PromiseRejectedResult => r.status === 'rejected')
    expect(results.filter(r => r.status === 'fulfilled')).toHaveLength(1)
    expect(rejected).toHaveLength(9)
    for (const r of rejected) expect(String(r.reason)).toMatch(/ALREADY_CLAIMED/)
    expect(await balanceOf(db.pool, u)).toBe(25)
  })

  it('daily can be claimed again after the cooldown', async () => {
    const u = await newProfile(db.pool, 0, { last_daily: new Date(Date.now() - 25 * 3600_000).toISOString() })
    expect(await one(`SELECT money_claim_daily($1, 25)`, [u])).toBe(25)
  })

  it('salary is paid once per period', async () => {
    const u = await newProfile(db.pool, 0)
    const monday = '2026-11-30T00:00:00Z'
    expect(await one(`SELECT money_pay_salary($1, 300, $2)`, [u, monday])).toBe(300)
    await expect(q(`SELECT money_pay_salary($1, 300, $2)`, [u, monday])).rejects.toThrow(/ALREADY_CLAIMED/)
    const [tx] = await txsOf(u)
    expect(tx).toMatchObject({ to_user_id: u, type: 'salary' })
  })

  it('settles pending transfers exactly once', async () => {
    const a = await newProfile(db.pool, 0)
    const b = await newProfile(db.pool, 0)
    await q(`INSERT INTO transactions (from_user_id, to_user_id, amount, type, description)
             VALUES ($1, $2, 15, 'transfer', 'PENDING: Virement de X')`, [a, b])
    expect(await one(`SELECT money_settle_pending_transfers()`)).toBe(1)
    expect(await balanceOf(db.pool, b)).toBe(15)
    const [tx] = await txsOf(b)
    expect(tx.description).toBe('Virement de X')
    expect(await one(`SELECT money_settle_pending_transfers()`)).toBe(0)
    expect(await balanceOf(db.pool, b)).toBe(15)
  })

  it('functions are not executable by authenticated', async () => {
    const u = await newProfile(db.pool, 100)
    const c = await db.pool.connect()
    try {
      await c.query('SET ROLE authenticated')
      await expect(c.query(`SELECT money_credit($1, 5, 'admin', 'x')`, [u])).rejects.toThrow(/permission denied/)
    } finally {
      await c.query('RESET ROLE')
      c.release()
    }
  })

  it('migration is idempotent', async () => {
    await expect(db.applyMigration()).resolves.toBeUndefined()
  })
})
