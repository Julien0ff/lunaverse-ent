import { beforeEach, describe, expect, it, vi } from 'vitest'

const answer = vi.hoisted(() => ({ value: null as any }))
vi.mock('../context', () => ({ supabase: {}, BLURPLE: 1 }))
vi.mock('@/lib/pronote-credentials', () => ({ readCredentials: vi.fn(async () => { if (answer.value instanceof Error) throw answer.value; return answer.value }) }))

import { readCredentials } from '@/lib/pronote-credentials'
import { handleCredentialsButton } from './credentials'

const press = async () => {
  const out: any[] = []
  const interaction: any = { customId: 'pn_creds|i1', user: { id: 'lucas' }, deferReply: async (v: any) => out.push(v), editReply: async (v: any) => out.push(v) }
  await handleCredentialsButton(interaction)
  return out
}
beforeEach(() => { vi.spyOn(console, 'error').mockImplementation(() => {}) })

describe('« Récupérer mes identifiants »', () => {
  it('always answers privately, with the credentials for the right student', async () => {
    answer.value = { status: 'ok', login: 'ldupont', password: 'a|b`c' }
    const [defer, reply] = await press()
    expect(defer).toEqual({ ephemeral: true })
    expect(readCredentials).toHaveBeenCalledWith({}, 'i1', 'lucas')
    const fields = reply.embeds[0].toJSON().fields
    expect(fields[0].value).toContain('ldupont')
    expect(fields[1].value).toContain('a|b`c')
  })

  it('explains the other cases without any credentials', async () => {
    answer.value = { status: 'forbidden' }
    expect((await press())[1].content).toMatch(/destiné/)
    answer.value = { status: 'missing' }
    expect((await press())[1].content).toMatch(/admin/)
    answer.value = new Error('down')
    expect((await press())[1].content).toMatch(/Réessaie/)
  })
})
