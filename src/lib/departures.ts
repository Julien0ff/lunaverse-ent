/**
 * Data of members who left the Discord server: dated on departure, deleted
 * after 14 days, kept if they come back (CGU, « Données personnelles »).
 */
export const DELETION_DELAY_MS = 14 * 24 * 3600 * 1000

export interface DepartureProfile {
  id: string
  discord_id: string
  left_at: string | null
}

export interface DepartureDeps {
  /** Discord ids of everyone on the server. Must throw if the list is incomplete. */
  listMemberIds(): Promise<Set<string>>
  /** true only when Discord itself answers that this person is not a member. */
  isConfirmedGone(discordId: string): Promise<boolean>
  listProfiles(): Promise<DepartureProfile[]>
  setLeftAt(profileId: string, date: string | null): Promise<void>
  deleteMember(profile: DepartureProfile): Promise<boolean>
  protectedIds: string[]
  now(): number
}

export async function sweepDepartures(deps: DepartureDeps) {
  const result = { marked: 0, returned: 0, deleted: 0 }
  const members = await deps.listMemberIds()
  // An empty list means the bot lost access, not that everybody left.
  if (members.size === 0) throw new Error('Discord returned no member: nothing is dated or deleted.')

  for (const profile of await deps.listProfiles()) {
    if (members.has(profile.discord_id) || deps.protectedIds.includes(profile.discord_id)) {
      if (profile.left_at) { await deps.setLeftAt(profile.id, null); result.returned++ }
      continue
    }
    if (!profile.left_at) {
      await deps.setLeftAt(profile.id, new Date(deps.now()).toISOString())
      result.marked++
      continue
    }
    if (deps.now() - Date.parse(profile.left_at) < DELETION_DELAY_MS) continue
    try {
      if (!(await deps.isConfirmedGone(profile.discord_id))) continue
      if (await deps.deleteMember(profile)) result.deleted++
    } catch (err) {
      // One failure must not block the others; it is retried the next day.
      console.error(`❌ Departure: could not delete profile ${profile.id}:`, err)
    }
  }
  return result
}

/** File names in the `cvs` bucket mentioned in an application's answers. */
export function cvFiles(questionsData: unknown): string[] {
  const text = JSON.stringify(questionsData ?? '')
  return Array.from(new Set(Array.from(text.matchAll(/\/cvs\/([\w.-]+)/g), m => m[1])))
}
