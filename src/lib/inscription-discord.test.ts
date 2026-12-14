import { beforeEach, describe, expect, it, vi } from 'vitest'
import { accountCreatedMessage, nextRoles, studentNickname, syncStudentOnDiscord } from './inscription-discord'

const db: any = {
  from: (t: string) => t === 'roles'
    ? { select: async () => ({ data: [{ name: 'Cyber', discord_role_id: 'r-cyber' }, { name: 'Crimino', discord_role_id: 'r-crim' }] }) }
    : { select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { value: [{ name: '3GA', roleId: 'r-3ga' }, '2GT1'] } }) }) }) },
}
const guildRoles = [{ id: 'r-eleve', name: 'Élève' }, { id: 'r-2gt1', name: '2gt1' }]
const student = { id: 'i1', discord_id: 'lucas', prenom: 'Lucas', nom: 'Dupont', classe: '3GA', options: ['Cyber'] }

let member: any
let patches: any[]
beforeEach(() => {
  process.env.DISCORD_BOT_TOKEN = 't'
  member = { status: 200, roles: ['r-vip'] }
  patches = []
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: any) => {
    if (init?.method === 'PATCH') { patches.push(JSON.parse(init.body)); return new Response('{}', { status: member.patch ?? 200 }) }
    if (url.endsWith('/roles')) return Response.json(guildRoles)
    return new Response(JSON.stringify({ roles: member.roles }), { status: member.status })
  }))
})

describe('nickname', () => {
  it('is « classe・Prénom NOM », at most 32 characters', () => {
    expect(studentNickname(student)).toBe('3GA・Lucas DUPONT')
    expect(studentNickname({ ...student, nom: 'x'.repeat(40) }).length).toBe(32)
  })
})

describe('Discord roles', () => {
  it('drops only the roles the previous record gave', () => {
    expect(nextRoles(['vip', 'a', 'b'], ['a', 'b'], ['b', 'c']).sort()).toEqual(['b', 'c', 'vip'])
  })

  it('gives student, class and club roles to a new student and keeps the others', async () => {
    expect(await syncStudentOnDiscord(db, null, student)).toBeNull()
    expect(patches[0].roles.sort()).toEqual(['r-3ga', 'r-cyber', 'r-eleve', 'r-vip'])
    expect(patches[0].nick).toBe('3GA・Lucas DUPONT')
  })

  it('swaps class and club when they change', async () => {
    member.roles = ['r-vip', 'r-eleve', 'r-3ga', 'r-cyber']
    await syncStudentOnDiscord(db, student, { ...student, classe: '2GT1', options: ['Crimino'] })
    expect(patches[0].roles.sort()).toEqual(['r-2gt1', 'r-crim', 'r-eleve', 'r-vip'])
  })

  it('warns, without failing, when the student left or Discord refuses', async () => {
    member.status = 404
    expect(await syncStudentOnDiscord(db, null, student)).toMatch(/plus sur le serveur/)
    member.status = 200; member.patch = 403
    expect(await syncStudentOnDiscord(db, null, student)).toMatch(/pseudo|rôles/)
  })
})

describe('account created message', () => {
  it('has a button holding only the enrolment id, or no button at all', () => {
    const msg = accountCreatedMessage(student, true)
    const buttons = msg.components![0].components
    expect(buttons[0]).toMatchObject({ custom_id: 'pn_creds|i1', label: 'Récupérer mes identifiants' })
    expect(msg.allowed_mentions).toEqual({ users: ['lucas'] })
    expect(accountCreatedMessage(student, false).components).toEqual([])
  })
})
