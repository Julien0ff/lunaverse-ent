// Wires the 14-day deletion (src/lib/departures.ts) to Discord and Supabase.
import { LUNAVERSE_GUILD_ID } from '@/lib/discord-role-sync'
import { cvFiles, sweepDepartures, type DepartureProfile } from '@/lib/departures'
import { client, supabase } from './context'

const UNKNOWN_MEMBER = 10007
const UNKNOWN_USER = 10013
const PAGE = 1000

/** Dates a departure (or clears it on return). Never blocks the caller: the daily sweep catches up. */
export async function setDeparture(discordId: string, date: string | null) {
  const { error } = await supabase.from('profiles').update({ left_at: date }).eq('discord_id', discordId)
  if (error) console.error('Departure date not saved:', error.message)
}

async function listProfiles() {
  const all: DepartureProfile[] = []
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase.from('profiles').select('id, discord_id, left_at').order('id').range(from, from + PAGE - 1)
    if (error) throw error
    all.push(...(data as DepartureProfile[]))
    if (data.length < PAGE) return all
  }
}

async function deleteMember(profile: DepartureProfile) {
  const { data: applications, error: readError } = await supabase.from('interviews').select('questions_data').eq('candidate_discord_id', profile.discord_id)
  if (readError) throw readError
  const files = (applications || []).flatMap(a => cvFiles(a.questions_data))
  if (files.length > 0) {
    const { error } = await supabase.storage.from('cvs').remove(files)
    if (error) throw error
  }

  const { data: deleted, error } = await supabase.rpc('delete_departed_member', { p_user: profile.id })
  if (error) throw error
  if (!deleted) return false

  // The login account holds the Discord name, picture and e-mail.
  const { error: authError } = await supabase.auth.admin.deleteUser(profile.id)
  if (authError && authError.status !== 404) console.error(`❌ Login account ${profile.id} to delete by hand in Supabase:`, authError.message)
  return true
}

export async function runDepartureSweep() {
  try {
    const guild = await client.guilds.fetch(LUNAVERSE_GUILD_ID)
    const result = await sweepDepartures({
      async listMemberIds() {
        const members = await guild.members.fetch()
        return new Set(members.keys())
      },
      async isConfirmedGone(discordId) {
        try {
          await guild.members.fetch({ user: discordId, force: true })
          return false
        } catch (err: any) {
          if (err?.code === UNKNOWN_MEMBER || err?.code === UNKNOWN_USER) return true
          throw err
        }
      },
      listProfiles,
      async setLeftAt(profileId, date) {
        const { error } = await supabase.from('profiles').update({ left_at: date }).eq('id', profileId)
        if (error) throw error
      },
      deleteMember,
      protectedIds: (process.env.ADMIN_DISCORD_IDS || '').split(',').map(s => s.trim()).filter(Boolean),
      now: Date.now,
    })
    console.log(`🧹 Departures: ${result.marked} dated, ${result.returned} back, ${result.deleted} deleted.`)
  } catch (err) {
    console.error('❌ Departure sweep stopped, nothing more deleted:', err)
  }
}
