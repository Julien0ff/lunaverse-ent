import { beforeEach, describe, expect, it, vi } from 'vitest'

const { loginQrCode } = vi.hoisted(() => ({ loginQrCode: vi.fn() }))
vi.mock('./pawnote/index.js', async (orig) => ({ ...(await orig<any>()), loginQrCode }))
vi.mock('./supabase-admin', () => ({ createSupabaseAdmin: () => { throw new Error('no db in this test') } }))

import { pairPronoteWithQr } from './pronote-sync'

const badCredentials = () => Object.assign(new Error('bad'), { name: 'BadCredentialsError' })
const qr = JSON.stringify({ login: '00', jeton: '00', url: 'https://pronote.example/mobile.direction.html' })

beforeEach(() => { loginQrCode.mockReset(); vi.spyOn(console, 'error').mockImplementation(() => {}) })

describe('pairPronoteWithQr session modes', () => {
  it('tries the official validation mode first, then the legacy appliMobile mode', async () => {
    loginQrCode.mockRejectedValue(badCredentials())
    await expect(pairPronoteWithQr({ qr, pin: '1111' })).rejects.toThrow(/Échec d'authentification/)
    expect(loginQrCode.mock.calls.map(c => c[1].cookies)).toEqual([['validationAppliMobile=1'], ['appliMobile=1']])
  })

  it('stops at the first mode Pronote accepts', async () => {
    loginQrCode.mockResolvedValueOnce({ url: 'u', token: 't', username: 'x', kind: 16, navigatorIdentifier: 'n' })
    await expect(pairPronoteWithQr({ qr, pin: '1111' })).rejects.toThrow('no db in this test')
    expect(loginQrCode).toHaveBeenCalledTimes(1)
  })

  it('does not retry on an error other than bad credentials', async () => {
    loginQrCode.mockRejectedValue(Object.assign(new Error('x'), { name: 'SuspendedIPError' }))
    await expect(pairPronoteWithQr({ qr, pin: '1111' })).rejects.toThrow(/suspendue/)
    expect(loginQrCode).toHaveBeenCalledTimes(1)
  })
})
