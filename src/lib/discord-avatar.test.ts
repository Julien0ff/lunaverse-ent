import { afterEach, describe, expect, it, vi } from 'vitest'
import { discordAvatarUrl, fetchDiscordAvatarUrl } from './discord-avatar'

describe('discordAvatarUrl', () => {
  it('builds the CDN URL from the avatar hash', () => {
    expect(discordAvatarUrl('123', 'abc')).toBe('https://cdn.discordapp.com/avatars/123/abc.png?size=256')
  })
  it('keeps animated avatars animated', () => {
    expect(discordAvatarUrl('123', 'a_abc')).toBe('https://cdn.discordapp.com/avatars/123/a_abc.gif?size=256')
  })
  it('falls back to the default avatar when there is no hash', () => {
    expect(discordAvatarUrl('175928847299117063', null)).toBe("https://cdn.discordapp.com/embed/avatars/2.png")
  })
})

describe('fetchDiscordAvatarUrl', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs() })

  it('returns the current avatar from the Discord API', async () => {
    vi.stubEnv('DISCORD_BOT_TOKEN', 't')
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ id: '123', avatar: 'newhash' }), { status: 200 })))
    expect(await fetchDiscordAvatarUrl('123')).toBe('https://cdn.discordapp.com/avatars/123/newhash.png?size=256')
  })

  it('returns null when Discord fails, so callers keep the stored avatar', async () => {
    vi.stubEnv('DISCORD_BOT_TOKEN', 't')
    vi.stubGlobal('fetch', vi.fn(async () => new Response('nope', { status: 500 })))
    expect(await fetchDiscordAvatarUrl('123')).toBeNull()
  })

  it('returns null without a bot token', async () => {
    vi.stubEnv('DISCORD_BOT_TOKEN', '')
    expect(await fetchDiscordAvatarUrl('123')).toBeNull()
  })
})
