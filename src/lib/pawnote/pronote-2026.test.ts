import { afterEach, describe, expect, it, vi } from 'vitest'
// eslint-disable-next-line @typescript-eslint/no-var-requires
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
