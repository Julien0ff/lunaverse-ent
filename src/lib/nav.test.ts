import { describe, expect, it } from 'vitest'
import { ADMIN_NAV, MOBILE_TABS, NAV_GROUPS, SECONDARY_NAV, adminItems, isActive } from './nav'

const hrefs = (items: { href: string }[]) => items.map(i => i.href)

describe('navigation model', () => {
  it('groups the main pages', () => {
    expect(NAV_GROUPS.map(g => g.title)).toEqual(['Scolarité', 'Vie', 'Social'])
    expect(NAV_GROUPS.map(g => hrefs(g.items))).toEqual([
      ['/dashboard', '/edt', '/devoirs', '/cantine', '/absences'],
      ['/bank', '/maison', '/shop', '/casino'],
      ['/messages', '/social'],
    ])
  })

  it('lists secondary pages with Pronote external last', () => {
    expect(hrefs(SECONDARY_NAV)).toEqual(['/impots', '/recrutement', '/satisfaction', 'PRONOTE'])
    expect(SECONDARY_NAV[3].external).toBe(true)
  })

  it('has four mobile tabs', () => {
    expect(hrefs(MOBILE_TABS)).toEqual(['/dashboard', '/edt', '/bank', '/messages'])
  })

  it('matches the active route by segment', () => {
    expect(isActive('/dashboard', '/dashboard')).toBe(true)
    expect(isActive('/bank/x', '/bank')).toBe(true)
    expect(isActive('/banking', '/bank')).toBe(false)
    expect(isActive('/dashboard/x', '/dashboard')).toBe(true)
  })

  it('gives admins every admin item', () => {
    expect(ADMIN_NAV).toHaveLength(17)
    expect(adminItems(['admin'])).toHaveLength(17)
    expect(adminItems(['Admin'])).toHaveLength(17)
  })

  it('gives the AED only absences', () => {
    expect(hrefs(adminItems(['AED']))).toEqual(['/admin/absences'])
    expect(hrefs(adminItems(['aed']))).toEqual(['/admin/absences'])
  })

  it('gives students nothing', () => {
    expect(adminItems(['eleve'])).toEqual([])
    expect(adminItems([])).toEqual([])
  })
})
