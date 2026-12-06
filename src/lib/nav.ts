import type { PapiconName } from '@/components/icons/Papicon'

export type NavItem = { href: string; label: string; icon: PapiconName; external?: boolean }

export const NAV_GROUPS: { title: 'Scolarité' | 'Vie' | 'Social'; items: NavItem[] }[] = [
  {
    title: 'Scolarité',
    items: [
      { href: '/dashboard', label: 'Accueil', icon: 'grid' },
      { href: '/edt', label: 'Emploi du temps', icon: 'calendar' },
      { href: '/devoirs', label: 'Devoirs', icon: 'tasks' },
      { href: '/cantine', label: 'Cantine', icon: 'cutlery' },
      { href: '/absences', label: 'Absences', icon: 'clock' },
    ],
  },
  {
    title: 'Vie',
    items: [
      { href: '/bank', label: 'Banque', icon: 'piggy-bank' },
      { href: '/maison', label: 'Maison', icon: 'home' },
      { href: '/shop', label: 'Boutique', icon: 'card' },
      { href: '/casino', label: 'Casino', icon: 'sparkles' },
    ],
  },
  {
    title: 'Social',
    items: [
      { href: '/messages', label: 'Messages', icon: 'text-bubble' },
      { href: '/social', label: 'Réseau', icon: 'globe' },
    ],
  },
]

/** `PRONOTE` is resolved to NEXT_PUBLIC_PRONOTE_URL by the shell. */
export const SECONDARY_NAV: NavItem[] = [
  { href: '/impots', label: 'Impôts', icon: 'pie' },
  { href: '/recrutement', label: 'Recrutement', icon: 'newspaper' },
  { href: '/satisfaction', label: 'Satisfaction', icon: 'pen' },
  { href: 'PRONOTE', label: 'Pronote', icon: 'external-link', external: true },
]

export const MOBILE_TABS: NavItem[] = [
  { href: '/dashboard', label: 'Accueil', icon: 'grid' },
  { href: '/edt', label: 'EDT', icon: 'calendar' },
  { href: '/bank', label: 'Banque', icon: 'piggy-bank' },
  { href: '/messages', label: 'Messages', icon: 'text-bubble' },
]

export const ADMIN_NAV: NavItem[] = [
  { href: '/admin/users', label: 'Utilisateurs', icon: 'user' },
  { href: '/admin/inscriptions', label: 'Inscriptions', icon: 'pen' },
  { href: '/admin/entretiens', label: 'Recrutement', icon: 'newspaper' },
  { href: '/admin/satisfaction', label: 'Questionnaires Sat.', icon: 'text-bubble' },
  { href: '/admin/classes', label: 'Classes', icon: 'tasks' },
  { href: '/admin/effectifs', label: 'Effectifs & Profs', icon: 'user' },
  { href: '/admin/options', label: 'Spécialités & Clubs', icon: 'sparkles' },
  { href: '/admin/cantine', label: 'Cantine', icon: 'cutlery' },
  { href: '/admin/finances', label: 'Finances', icon: 'piggy-bank' },
  { href: '/admin/primes', label: 'Primes & Aides', icon: 'crown' },
  { href: '/admin/shop', label: 'Boutique', icon: 'card' },
  { href: '/admin/houses', label: 'Maisons', icon: 'home' },
  { href: '/admin/roles', label: 'Rôles & Salaires', icon: 'crown' },
  { href: '/admin/declarations', label: 'Déclarations', icon: 'newspaper' },
  { href: '/admin/annonces', label: 'Annonces', icon: 'bell' },
  { href: '/admin/absences', label: 'Absences', icon: 'clock' },
  { href: '/admin/discord', label: 'Intégration Discord', icon: 'gears' },
]

export function isActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(href + '/')
}

/** Admins see every admin page; the AED sees only absences; everyone else none. */
export function adminItems(roleNames: string[]): NavItem[] {
  const names = roleNames.map(n => n.toLowerCase())
  if (names.includes('admin')) return ADMIN_NAV
  if (names.includes('aed')) return ADMIN_NAV.filter(i => i.href === '/admin/absences')
  return []
}
