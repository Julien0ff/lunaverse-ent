import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto'
import type { SupabaseClient } from '@supabase/supabase-js'

/**
 * Pronote credentials handed to a newly enrolled student: the site encrypts and
 * stores them, the bot decrypts them when the student presses the button.
 * Server-side only.
 */
type Db = Pick<SupabaseClient, 'from'>
const TABLE = 'pronote_credentials_delivery'
export const CREDENTIALS_DAYS = 7

const keyFrom = (secret: string) => Buffer.from(hkdfSync('sha256', secret, '', 'pronote-credentials-v1', 32))

function serviceSecret() {
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!secret) throw new Error('SUPABASE_SERVICE_ROLE_KEY manquante : identifiants impossibles à chiffrer.')
  return secret
}

/** AES-256-GCM, bound to the enrolment so a row cannot be moved to another student. */
export function sealPassword(plain: string, inscriptionId: string, secret = serviceSecret()) {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', keyFrom(secret), iv).setAAD(Buffer.from(inscriptionId))
  const body = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()])
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString('base64')
}

export function openPassword(sealed: string, inscriptionId: string, secret = serviceSecret()) {
  const raw = Buffer.from(sealed, 'base64')
  const decipher = createDecipheriv('aes-256-gcm', keyFrom(secret), raw.subarray(0, 12), { authTagLength: 16 })
    .setAAD(Buffer.from(inscriptionId))
    .setAuthTag(raw.subarray(12, 28))
  return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString('utf8')
}

/** Ties the sealed password of a sync account to its class. */
export const accountSeal = (className: string) => `pronote-account:${className}`

/** Replaces any credentials already waiting for this student. */
export async function saveCredentials(db: Db, inscriptionId: string, login: string, password: string) {
  const now = Date.now()
  const { error } = await db.from(TABLE).upsert({
    inscription_id: inscriptionId,
    login,
    password_encrypted: sealPassword(password, inscriptionId),
    created_at: new Date(now).toISOString(),
    expires_at: new Date(now + CREDENTIALS_DAYS * 86_400_000).toISOString(),
  })
  if (error) throw new Error(`Identifiants non enregistrés : ${error.message}`)
}

export async function deleteCredentials(db: Db, inscriptionId: string) {
  const { error } = await db.from(TABLE).delete().eq('inscription_id', inscriptionId)
  if (error) throw new Error(`Identifiants non supprimés : ${error.message}`)
}

export async function purgeExpiredCredentials(db: Db) {
  const { error } = await db.from(TABLE).delete().lt('expires_at', new Date().toISOString())
  if (error) throw new Error(`Purge des identifiants : ${error.message}`)
}

export type CredentialsAnswer = { status: 'ok'; login: string; password: string } | { status: 'forbidden' | 'missing' }

export async function readCredentials(db: Db, inscriptionId: string, discordId: string): Promise<CredentialsAnswer> {
  const { data: inscription, error } = await db.from('inscriptions').select('discord_id').eq('id', inscriptionId).maybeSingle()
  if (error) throw new Error(error.message)
  if (!inscription) return { status: 'missing' }
  if (inscription.discord_id !== discordId) return { status: 'forbidden' }

  const { data: row, error: rowError } = await db.from(TABLE).select('login, password_encrypted, expires_at').eq('inscription_id', inscriptionId).maybeSingle()
  if (rowError) throw new Error(rowError.message)
  if (!row || new Date(row.expires_at).getTime() <= Date.now()) return { status: 'missing' }
  return { status: 'ok', login: row.login, password: openPassword(row.password_encrypted, inscriptionId) }
}
