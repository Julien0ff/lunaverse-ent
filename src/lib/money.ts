import { NextResponse } from 'next/server'
import type { SupabaseClient } from '@supabase/supabase-js'
import { createSupabaseAdmin } from '@/lib/supabase-admin'

/**
 * The only way to change a balance. Every call is one atomic Postgres
 * function (supabase/migrations/20261206120000_money_functions.sql): the
 * funds check, the write and the `transactions` log happen together.
 */

export type MoneyKind =
  | 'daily' | 'salary' | 'transfer' | 'shop' | 'casino' | 'house'
  | 'rent' | 'tax' | 'canteen' | 'admin' | 'declaration'
export type Wallet = 'main' | 'dirty'
export type MoneyErrorCode =
  | 'INVALID_AMOUNT' | 'INVALID_KIND' | 'INVALID_WALLET' | 'INSUFFICIENT_FUNDS'
  | 'PROFILE_NOT_FOUND' | 'SELF_TRANSFER' | 'ALREADY_CLAIMED'

const ERRORS: Record<MoneyErrorCode, { status: number; message: string }> = {
  INVALID_AMOUNT: { status: 400, message: 'Montant invalide.' },
  INSUFFICIENT_FUNDS: { status: 400, message: 'Solde insuffisant.' },
  PROFILE_NOT_FOUND: { status: 404, message: 'Destinataire introuvable.' },
  SELF_TRANSFER: { status: 400, message: "Tu ne peux pas t'envoyer de l'argent à toi-même." },
  ALREADY_CLAIMED: { status: 409, message: 'Déjà récupéré, reviens plus tard.' },
  INVALID_KIND: { status: 500, message: 'Opération invalide.' },
  INVALID_WALLET: { status: 500, message: 'Opération invalide.' },
}
const CODES = Object.keys(ERRORS) as MoneyErrorCode[]

export class MoneyError extends Error {
  readonly status: number
  readonly userMessage: string
  constructor(readonly code: MoneyErrorCode) {
    super(code)
    this.name = 'MoneyError'
    this.status = ERRORS[code].status
    this.userMessage = ERRORS[code].message
  }
}

const MAX_AMOUNT = 1_000_000_000

/** Parses user input into a positive amount rounded to the cent, or throws INVALID_AMOUNT. */
export function parseAmount(input: unknown): number {
  let n: number
  if (typeof input === 'number') n = input
  else if (typeof input === 'string' && /^\s*\d+(\.\d+)?\s*$/.test(input)) n = Number(input)
  else throw new MoneyError('INVALID_AMOUNT')
  if (!Number.isFinite(n)) throw new MoneyError('INVALID_AMOUNT')
  const rounded = Math.round(n * 100) / 100
  if (rounded <= 0 || rounded > MAX_AMOUNT) throw new MoneyError('INVALID_AMOUNT')
  return rounded
}

let injected: Pick<SupabaseClient, 'rpc'> | null = null

/** Overrides the client used for money RPCs (the bot passes its own; tests pass a fake). */
export function setMoneyClient(client: Pick<SupabaseClient, 'rpc'> | null) {
  injected = client
}

async function call(fn: string, args: Record<string, unknown>): Promise<number> {
  const client = injected ?? createSupabaseAdmin()
  const { data, error } = await client.rpc(fn, args)
  if (error) {
    const code = CODES.find(c => error.message?.includes(c))
    if (code) throw new MoneyError(code)
    throw new Error(`${fn} failed: ${error.message}`)
  }
  return Number(data)
}

type Meta = Record<string, unknown>

export function credit(userId: string, amount: number, kind: MoneyKind, description: string,
  opts: { wallet?: Wallet; meta?: Meta } = {}): Promise<number> {
  return call('money_credit', {
    p_user: userId, p_amount: amount, p_kind: kind, p_description: description,
    p_wallet: opts.wallet ?? 'main', p_meta: opts.meta ?? {},
  })
}

export function debit(userId: string, amount: number, kind: MoneyKind, description: string,
  opts: { wallet?: Wallet; meta?: Meta; allowNegative?: boolean } = {}): Promise<number> {
  return call('money_debit', {
    p_user: userId, p_amount: amount, p_kind: kind, p_description: description,
    p_wallet: opts.wallet ?? 'main', p_meta: opts.meta ?? {}, p_allow_negative: opts.allowNegative ?? false,
  })
}

export function transfer(fromId: string, toId: string, amount: number, description: string, meta: Meta = {}): Promise<number> {
  return call('money_transfer', { p_from: fromId, p_to: toId, p_amount: amount, p_description: description, p_meta: meta })
}

export function claimDaily(userId: string, amount: number): Promise<number> {
  return call('money_claim_daily', { p_user: userId, p_amount: amount })
}

export function paySalary(userId: string, amount: number, periodStart: Date): Promise<number> {
  return call('money_pay_salary', { p_user: userId, p_amount: amount, p_period_start: periodStart.toISOString() })
}

export function settlePendingTransfers(): Promise<number> {
  return call('money_settle_pending_transfers', {})
}

/** JSON error response for a MoneyError, or null so the caller handles other errors. */
export function moneyErrorResponse(err: unknown): NextResponse | null {
  if (!(err instanceof MoneyError)) return null
  return NextResponse.json({ error: err.userMessage }, { status: err.status })
}
