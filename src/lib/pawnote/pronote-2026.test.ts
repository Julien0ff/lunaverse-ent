import { afterEach, describe, expect, it, vi } from 'vitest'
const pawnote = require('./index.js')
const { transformCredentials, identify, Request } = pawnote.__test

afterEach(() => vi.restoreAllMocks())

describe('Pronote 2026 login (Pawnote-LTS fixes)', () => {
  it('lowercases a password when Pronote asks for it', () => {
    const auth = { username: 'Admin', password: 'SeCrEt' }
    transformCredentials(auth, 'password', { modeCompLog: 1, modeCompMdp: 1 })
    expect(auth).toEqual({ username: 'admin', password: 'secret' })
  })

  it('never lowercases a QR/mobile token (it would break the challenge key)', () => {
    const auth = { username: 'Admin', token: 'AbCdEf123' }
    transformCredentials(auth, 'token', { modeCompLog: 0, modeCompMdp: 1 })
    expect(auth.token).toBe('AbCdEf123')
  })

  it('sends the saved token as loginTokenSAV when identifying with a token', async () => {
    let sent: any
    vi.spyOn(Request.prototype, 'send').mockImplementation(async function (this: any) {
      sent = this.data
      return { data: { data: { alea: 'x' } } }
    })
    const session = { instance: { version: [2026, 0, 0] }, information: { accountKind: 3 } }
    await identify(session, {
      username: 'u', deviceUUID: 'd', loginTokenSAV: 'TOKEN',
      requestFirstMobileAuthentication: false, reuseMobileAuthentication: true, requestFromQRCode: false, useCAS: false,
    })
    expect(sent.data.loginTokenSAV).toBe('TOKEN')
  })
})

describe('QR login session cookie (Pronote 2026.2 validation mode)', () => {
  async function firstPageCookie(opts: Record<string, unknown>) {
    let cookie: string | undefined
    const fetcher = async (req: any) => {
      cookie = req.headers?.Cookie ?? req.headers?.cookie
      throw new Error('stop after first request')
    }
    const session = pawnote.createSessionHandle(fetcher)
    const qr = { login: '00', jeton: '00', url: 'https://pronote.example/mobile.direction.html' }
    await expect(pawnote.loginQrCode(session, { deviceUUID: 'd', pin: '1111', qr, ...opts })).rejects.toThrow('stop')
    return cookie
  }

  it('opens the session with the appliMobile cookie by default', async () => {
    expect(await firstPageCookie({})).toBe('appliMobile=1')
  })

  it('can open the session in validation mode, like the official app scanning a QR code', async () => {
    expect(await firstPageCookie({ cookies: ['validationAppliMobile=1'] })).toBe('validationAppliMobile=1')
  })
})
