/** CDN URL for a Discord user's avatar; animated hashes ("a_…") stay animated. */
export function discordAvatarUrl(discordId: string, hash: string | null | undefined): string {
  if (!hash) {
    // New-username accounts: default avatar index is (id >> 22) % 6.
    let index = 0
    try { index = Number((BigInt(discordId) >> BigInt(22)) % BigInt(6)) } catch { /* non-numeric id */ }
    return `https://cdn.discordapp.com/embed/avatars/${index}.png`
  }
  const ext = hash.startsWith('a_') ? 'gif' : 'png'
  return `https://cdn.discordapp.com/avatars/${discordId}/${hash}.${ext}?size=256`
}

/**
 * Current avatar of a Discord user, read with the bot token.
 * Returns null on any failure so callers keep what they already have.
 */
export async function fetchDiscordAvatarUrl(discordId: string, timeoutMs = 2500): Promise<string | null> {
  const token = process.env.DISCORD_BOT_TOKEN
  if (!token || !/^\d+$/.test(discordId)) return null
  try {
    const res = await fetch(`https://discord.com/api/v10/users/${discordId}`, {
      headers: { Authorization: `Bot ${token}` },
      signal: AbortSignal.timeout(timeoutMs),
      cache: 'no-store',
    })
    if (!res.ok) return null
    const user = await res.json()
    return discordAvatarUrl(discordId, user.avatar)
  } catch {
    return null
  }
}
