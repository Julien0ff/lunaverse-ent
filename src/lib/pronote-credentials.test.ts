import { beforeEach, describe, expect, it } from 'vitest'
import { openPassword, purgeExpiredCredentials, readCredentials, saveCredentials, sealPassword } from './pronote-credentials'

process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-key'

// Minimal stand-in for the two tables involved.
const tables: Record<string, any[]> = {}
const db: any = {
  from: (t: string) => {
    const rows = (tables[t] ??= [])
    return {
      upsert: async (v: any) => {
        const i = rows.findIndex(r => r.inscription_id === v.inscription_id)
        if (i >= 0) rows[i] = v; else rows.push(v)
        return { error: null }
      },
      select: () => ({ eq: (c: string, v: any) => ({ maybeSingle: async () => ({ data: rows.find(r => r[c] === v) ?? null, error: null }) }) }),
      delete: () => ({
        eq: async (c: string, v: any) => { tables[t] = rows.filter(r => r[c] !== v); return { error: null } },
        lt: async (c: string, v: any) => { tables[t] = rows.filter(r => !(r[c] < v)); return { error: null } },
      }),
    }
  },
}

beforeEach(() => {
  tables.inscriptions = [{ id: 'i1', discord_id: 'lucas' }, { id: 'i2', discord_id: 'emma' }]
  tables.pronote_credentials_delivery = []
})

describe('password encryption', () => {
  it('round-trips, accents included, and never shows the password', () => {
    const sealed = sealPassword('Été|2026 `x`', 'i1', 'k')
    expect(sealed).not.toContain('2026')
    expect(openPassword(sealed, 'i1', 'k')).toBe('Été|2026 `x`')
  })

  it('refuses a modified text, another key, and a row copied to another student', () => {
    const sealed = sealPassword('secret', 'i1', 'k')
    const bytes = Buffer.from(sealed, 'base64'); bytes[bytes.length - 1] ^= 1
    expect(() => openPassword(bytes.toString('base64'), 'i1', 'k')).toThrow()
    expect(() => openPassword(sealed, 'i1', 'other')).toThrow()
    expect(() => openPassword(sealed, 'i2', 'k')).toThrow()
  })
})

describe('credentials delivery', () => {
  it('gives them to the right student only', async () => {
    await saveCredentials(db, 'i1', 'ldupont', 'secret')
    expect(await readCredentials(db, 'i1', 'lucas')).toEqual({ status: 'ok', login: 'ldupont', password: 'secret' })
    expect(await readCredentials(db, 'i1', 'emma')).toEqual({ status: 'forbidden' })
    expect(JSON.stringify(tables)).not.toContain('secret')
  })

  it('keeps only the latest ones when sent twice', async () => {
    await saveCredentials(db, 'i1', 'ldupont', 'old')
    await saveCredentials(db, 'i1', 'ldupont', 'new')
    expect(tables.pronote_credentials_delivery).toHaveLength(1)
    expect(await readCredentials(db, 'i1', 'lucas')).toMatchObject({ password: 'new' })
  })

  it('expires them after 7 days and purges them', async () => {
    await saveCredentials(db, 'i1', 'ldupont', 'secret')
    const row = tables.pronote_credentials_delivery[0]
    const days = (new Date(row.expires_at).getTime() - Date.now()) / 86_400_000
    expect(days).toBeGreaterThan(6.99); expect(days).toBeLessThanOrEqual(7)
    row.expires_at = new Date(Date.now() - 1000).toISOString()
    expect(await readCredentials(db, 'i1', 'lucas')).toEqual({ status: 'missing' })
    await purgeExpiredCredentials(db)
    expect(tables.pronote_credentials_delivery).toHaveLength(0)
  })

  it('answers missing when nothing was sent or the enrolment is gone', async () => {
    expect(await readCredentials(db, 'i1', 'lucas')).toEqual({ status: 'missing' })
    expect(await readCredentials(db, 'nope', 'lucas')).toEqual({ status: 'missing' })
  })
})
