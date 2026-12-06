const NNBSP = ' '
const MINUS = '−'
const whole = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 })
const cents = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

/** « 28 030 € », « 12,50 € »; with `sign`, « + 50 € » / « − 4 € ». */
export function formatEuros(n: number, opts: { sign?: boolean } = {}): string {
  const value = Number.isFinite(n) ? n : 0
  const abs = Math.abs(value)
  const body = (Number.isInteger(abs) ? whole : cents).format(abs) + NNBSP + '€'
  if (value < 0) return opts.sign ? `${MINUS}${NNBSP}${body}` : `${MINUS}${body}`
  if (opts.sign && value > 0) return `+${NNBSP}${body}`
  return body
}
