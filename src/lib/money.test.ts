import { afterEach, describe, expect, it } from 'vitest'
import { MoneyError, debit, moneyErrorResponse, parseAmount, setMoneyClient, transfer } from './money'

type Call = { fn: string; args: Record<string, unknown> }

function fakeClient(result: { data?: unknown; error?: { message: string } | null }) {
  const calls: Call[] = []
  const client = {
    rpc: async (fn: string, args: Record<string, unknown>) => {
      calls.push({ fn, args })
      return { data: result.data ?? null, error: result.error ?? null }
    },
  }
  return { client, calls }
}

afterEach(() => setMoneyClient(null))

describe('parseAmount', () => {
  it('accepts numbers and numeric strings', () => {
    expect(parseAmount('12.345')).toBe(12.35)
    expect(parseAmount(5)).toBe(5)
  })

  it('rejects hostile input', () => {
    for (const bad of [-50, 0, 'abc', NaN, Infinity, 1e12, null, undefined, {}, '', '10abc', 0.004]) {
      let err: unknown
      try { parseAmount(bad) } catch (e) { err = e }
      expect(err, `input ${String(bad)}`).toBeInstanceOf(MoneyError)
      expect((err as MoneyError).code).toBe('INVALID_AMOUNT')
    }
  })
})

describe('rpc wrappers', () => {
  it('debit calls money_debit with snake_case params', async () => {
    const { client, calls } = fakeClient({ data: 40 })
    setMoneyClient(client as any)
    await expect(debit('u1', 10, 'shop', 'Achat')).resolves.toBe(40)
    expect(calls).toEqual([{
      fn: 'money_debit',
      args: { p_user: 'u1', p_amount: 10, p_kind: 'shop', p_description: 'Achat', p_wallet: 'main', p_meta: {}, p_allow_negative: false },
    }])
  })

  it('maps Postgres error text to MoneyError', async () => {
    const { client } = fakeClient({ error: { message: 'INSUFFICIENT_FUNDS' } })
    setMoneyClient(client as any)
    const err = await transfer('a', 'b', 5, 'x').catch(e => e)
    expect(err).toBeInstanceOf(MoneyError)
    expect(err.code).toBe('INSUFFICIENT_FUNDS')
    expect(err.status).toBe(400)
    expect(err.userMessage).toBe('Solde insuffisant.')
  })

  it('rethrows unknown database errors as plain errors', async () => {
    const { client } = fakeClient({ error: { message: 'connection reset' } })
    setMoneyClient(client as any)
    const err = await debit('u1', 1, 'shop', 'x').catch(e => e)
    expect(err).not.toBeInstanceOf(MoneyError)
    expect(String(err.message)).toContain('connection reset')
  })
})

describe('moneyErrorResponse', () => {
  it('builds a JSON response for MoneyError', async () => {
    const res = moneyErrorResponse(new MoneyError('ALREADY_CLAIMED'))!
    expect(res.status).toBe(409)
    expect(await res.json()).toEqual({ error: 'Déjà récupéré, reviens plus tard.' })
  })

  it('says "Profil introuvable." for a missing profile (not only recipients)', () => {
    expect(new MoneyError('PROFILE_NOT_FOUND').userMessage).toBe('Profil introuvable.')
  })

  it('returns null for other errors', () => {
    expect(moneyErrorResponse(new Error('boom'))).toBeNull()
  })
})
