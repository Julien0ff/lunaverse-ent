import { isCancelled, type CourseData, type HomeworkData } from './normalize'
import type { Plan } from './plan'
import { longDate, mondayOf } from './time'
import type { ClassInfo, GroupMap } from './visibility'

const RED = 0xed4245, YELLOW = 0xfee75c, GREEN = 0x57f287, BLUE = 0x5865f2
const hm = (t: string) => t.slice(0, 5)
const digits = (v: unknown) => String(v ?? '').replace(/\D/g, '')

export interface Alert { groups: string[]; embed: any }
export type AnnouncedCourse = Pick<CourseData, 'subject' | 'start_time' | 'end_time' | 'teacher_name' | 'room' | 'status' | 'status_note'>
  & { target_class: string; course_date?: string | null; group_names?: string[] | null }

const reason = (c: AnnouncedCourse) => c.status_note || (c.status === 'prof_absent' ? 'Professeur absent' : 'Cours annulé')
const when = (c: CourseData) => `${longDate(c.course_date)}, ${hm(c.start_time)} – ${hm(c.end_time)}`
const embed = (title: string, color: number, lines: (string | false | null | undefined)[]) => ({
  title: title.slice(0, 256), color, description: lines.filter(Boolean).join('\n').slice(0, 4000),
  footer: { text: 'LunaVerse ENT — Pronote' }, timestamp: new Date().toISOString(),
})

/** Messages for what changed. `now` is the school's date and time: the past is not news. */
export function courseAlerts(plan: Plan<CourseData>, existing: Pick<CourseData, 'course_date'>[], now: { date: string; time: string }): Alert[] {
  if (!existing.length) return [] // first sync: everything would look new
  const ahead = (c: CourseData) => c.course_date > now.date || (c.course_date === now.date && c.end_time > now.time)
  const alerts: Alert[] = []

  for (const { before, after } of plan.update) {
    if (!ahead(after)) continue
    const cancelled = isCancelled(after.status)
    const moved = before.start_time !== after.start_time || before.end_time !== after.end_time
    const room = !!after.room && before.room !== after.room
    const teacher = !!after.teacher_name && before.teacher_name !== after.teacher_name
    const status = before.status !== after.status
    if (cancelled ? !status : !(status || moved || room || teacher)) continue
    const was = (changed: boolean, old: string | null) => (changed && old ? ` *(avant : ${old})*` : '')
    alerts.push({
      groups: after.group_names,
      embed: cancelled
        ? embed(`🚫 COURS ANNULÉ : ${after.subject.toUpperCase()}`, RED, [`**${when(after)}**`, `**Motif :** ${reason(after)}`, after.teacher_name && `**Professeur :** ${after.teacher_name}`])
        : status && after.status === 'normal'
        ? embed(`✅ COURS MAINTENU : ${after.subject.toUpperCase()}`, GREEN, [`**${when(after)}**`, after.room && `**Salle :** ${after.room}`])
        : embed(`⚠️ COURS MODIFIÉ : ${after.subject.toUpperCase()}`, YELLOW, [
          `**${when(after)}**${was(moved, `${hm(before.start_time)} – ${hm(before.end_time)}`)}`,
          after.room && `**Salle :** ${after.room}${was(room, before.room)}`,
          after.teacher_name && `**Professeur :** ${after.teacher_name}${was(teacher, before.teacher_name)}`,
          after.status_note && `*${after.status_note}*`,
        ]),
    })
  }

  // A week seen for the first time is not a change; a slot added to a known week is.
  const knownWeeks = new Set(existing.map(c => mondayOf(c.course_date)))
  for (const c of plan.insert) {
    if (c.status === 'normal' || !ahead(c) || !knownWeeks.has(mondayOf(c.course_date))) continue
    alerts.push({
      groups: c.group_names,
      embed: isCancelled(c.status)
        ? embed(`🚫 COURS ANNULÉ : ${c.subject.toUpperCase()}`, RED, [`**${when(c)}**`, `**Motif :** ${reason(c)}`])
        : embed(`⚠️ COURS MODIFIÉ : ${c.subject.toUpperCase()}`, YELLOW, [`**${when(c)}**`, c.room && `**Salle :** ${c.room}`, c.teacher_name && `**Professeur :** ${c.teacher_name}`, c.status_note && `*${c.status_note}*`]),
    })
  }
  return alerts
}

export function homeworkAlerts(plan: Plan<HomeworkData>, today: string): Alert[] {
  return plan.insert.filter(h => h.due_date >= today).map(h => ({
    groups: h.group_names,
    embed: embed(`📝 NOUVEAU DEVOIR : ${h.subject.toUpperCase()}`, BLUE, [`**${h.title}**`, h.description && h.description.slice(0, 600), `📅 **Pour ${longDate(h.due_date)}**`]),
  }))
}

/** Posted when a course begins. */
export function startEmbed(c: AnnouncedCourse) {
  const hours = `**Horaire :** ${hm(c.start_time)} – ${hm(c.end_time)}`
  if (isCancelled(c.status)) return embed(`🚫 COURS ANNULÉ : ${c.subject.toUpperCase()}`, RED, [hours, `**Motif :** ${reason(c)}`])
  const changed = c.status !== 'normal'
  return embed(`${changed ? '⚠️ COURS MODIFIÉ' : '📚 DÉBUT DU COURS'} : ${c.subject.toUpperCase()}`, changed ? YELLOW : BLUE, [
    hours, `**Salle :** ${c.room || 'non précisée'}`, `**Professeur :** ${c.teacher_name || 'non précisé'}`, c.status_note && `*${c.status_note}*`,
  ])
}

export interface Directory { classes: ClassInfo[]; groups: GroupMap; clubRoles: { name: string; discord_role_id: string | null }[] }

/** Class course: class role. Club course: club role only, or nobody while the group is not linked. */
export function mentionFor(target: ClassInfo, groups: string[], dir: Directory): string[] {
  if (!groups.length) return [digits(target.roleId)].filter(Boolean)
  return Array.from(new Set(groups.map(g => digits(dir.clubRoles.find(r => dir.groups[g] && r.name.toLowerCase() === dir.groups[g].toLowerCase())?.discord_role_id)).filter(Boolean)))
}

/** One message per audience, however many changes: up to 10 embeds each. Returns how many alerts went out. */
export async function sendAlerts(classe: string, alerts: Alert[], dir: Directory): Promise<number> {
  const token = process.env.DISCORD_BOT_TOKEN
  const target = dir.classes.find(c => c.name.toLowerCase().trim() === classe.toLowerCase().trim())
  const channel = digits(target?.channelId)
  if (!alerts.length || !token || !target || !channel) return 0
  const audiences = new Map<string, any[]>()
  for (const a of alerts) {
    const key = mentionFor(target, a.groups, dir).join(',')
    audiences.set(key, [...(audiences.get(key) || []), a.embed])
  }
  let sent = 0
  for (const [key, embeds] of Array.from(audiences)) {
    const roles = key ? key.split(',') : []
    for (const batch of batches(embeds)) {
      try {
        const res = await fetch(`https://discord.com/api/v10/channels/${channel}/messages`, {
          method: 'POST',
          headers: { Authorization: `Bot ${token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ content: roles.map(r => `<@&${r}>`).join(' ') || undefined, embeds: batch, allowed_mentions: { roles } }),
        })
        if (res.ok) sent += batch.length
        else console.error('[Pronote] Discord refused an alert:', res.status, await res.text())
      } catch (err) { console.error('[Pronote] Alert not sent:', err) }
    }
  }
  return sent
}

/** Discord takes 10 embeds and 6000 characters per message. */
function batches(embeds: any[]): any[][] {
  const out: any[][] = []
  let size = Infinity
  for (const e of embeds) {
    const length = e.title.length + e.description.length + e.footer.text.length
    if (size + length > 5800 || out[out.length - 1].length === 10) { out.push([]); size = 0 }
    out[out.length - 1].push(e)
    size += length
  }
  return out
}

