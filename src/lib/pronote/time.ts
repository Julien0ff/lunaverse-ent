/** Wall-clock time in Paris: the bot and Vercel do not run in that zone. */
export function parisNow(at = new Date()) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Europe/Paris', hourCycle: 'h23',
      year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
    }).formatToParts(at).map(x => [x.type, x.value]),
  )
  const date = `${p.year}-${p.month}-${p.day}`
  return { date, time: `${p.hour}:${p.minute}:${p.second}`, day: dayOf(date) }
}

/** 0 = Sunday … 6 = Saturday, for a YYYY-MM-DD date. */
export const dayOf = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay()

export const addDays = (date: string, days: number) =>
  new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10)

/** Monday of the week holding this date. */
export const mondayOf = (date: string) => addDays(date, -((dayOf(date) + 6) % 7))

/** « samedi 19 décembre » */
export const longDate = (date: string) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })
