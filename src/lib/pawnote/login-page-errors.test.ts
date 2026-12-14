import { describe, expect, it } from 'vitest'
const pawnote = require('./index.js')

// Pronote's error pages carry no version number, unlike its login pages.
const login = (status: number, content: string) =>
  pawnote.loginToken(pawnote.createSessionHandle(async () => ({ status, content, headers: new Headers() })), {
    url: 'https://pronote.example', kind: 16, username: 'u', token: 't', deviceUUID: 'd',
  })

describe('Reason given when the Pronote login page cannot be opened', () => {
  it('reports a suspended IP as such', async () => {
    await expect(login(200, '<h1>Votre adresse IP est provisoirement suspendue !</h1>')).rejects.toMatchObject({ name: 'SuspendedIPError' })
  })

  it('reports a site that is momentarily down as such', async () => {
    await expect(login(200, '<h1>Le site est momentanément indisponible</h1>')).rejects.toMatchObject({ name: 'BusyPageError' })
  })

  it('names the page, status and title otherwise', async () => {
    await expect(login(404, "<title>LunaVerse RP - PRONOTE</title><p>La page demandée n'existe pas</p>")).rejects.toMatchObject({
      name: 'PageUnavailableError',
      message: expect.stringMatching(/mobile\.direction\.html.*404.*LunaVerse RP - PRONOTE/),
    })
  })
})
