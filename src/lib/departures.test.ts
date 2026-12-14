import { beforeEach, describe, expect, it, vi } from 'vitest'
import { cvFiles, sweepDepartures, type DepartureDeps, type DepartureProfile } from './departures'

const DAY = 24 * 3600 * 1000
const NOW = Date.parse('2027-01-20T12:00:00Z')
const ago = (days: number) => new Date(NOW - days * DAY).toISOString()
const profile = (discord_id: string, left_at: string | null = null): DepartureProfile => ({ id: `p-${discord_id}`, discord_id, left_at })

let deps: DepartureDeps
const setup = (profiles: DepartureProfile[], over: Partial<DepartureDeps> = {}) => {
  deps = {
    listMemberIds: async () => new Set(['here']),
    isConfirmedGone: vi.fn(async () => true),
    listProfiles: async () => profiles,
    setLeftAt: vi.fn(async () => {}),
    deleteMember: vi.fn(async () => true),
    protectedIds: ['boss'],
    now: () => NOW,
    ...over,
  }
  return sweepDepartures(deps)
}
beforeEach(() => { vi.spyOn(console, 'error').mockImplementation(() => {}) })

describe('sweepDepartures', () => {
  it('leaves present members alone', async () => {
    await setup([profile('here')])
    expect(deps.setLeftAt).not.toHaveBeenCalled()
    expect(deps.deleteMember).not.toHaveBeenCalled()
  })
  it('dates a departure the first time, without deleting', async () => {
    expect(await setup([profile('gone')])).toEqual({ marked: 1, returned: 0, deleted: 0 })
    expect(deps.setLeftAt).toHaveBeenCalledWith('p-gone', new Date(NOW).toISOString())
  })
  it('waits the full 14 days', async () => {
    await setup([profile('gone', ago(13.99))])
    expect(deps.deleteMember).not.toHaveBeenCalled()
  })
  it('deletes after 14 days', async () => {
    expect((await setup([profile('gone', ago(14))])).deleted).toBe(1)
  })
  it('cancels when the member is back, even after 14 days', async () => {
    expect(await setup([profile('here', ago(30))])).toEqual({ marked: 0, returned: 1, deleted: 0 })
    expect(deps.setLeftAt).toHaveBeenCalledWith('p-here', null)
  })
  it('does not delete when Discord does not confirm', async () => {
    await setup([profile('gone', ago(30))], { isConfirmedGone: async () => false })
    expect(deps.deleteMember).not.toHaveBeenCalled()
  })
  it('never touches protected admins', async () => {
    await setup([profile('boss', null)])
    expect(deps.setLeftAt).not.toHaveBeenCalled()
  })
  it('stops when the member list is empty or fails', async () => {
    await expect(setup([profile('gone', ago(30))], { listMemberIds: async () => new Set() })).rejects.toThrow()
    await expect(setup([profile('gone', ago(30))], { listMemberIds: async () => { throw new Error('timeout') } })).rejects.toThrow('timeout')
    expect(deps.deleteMember).not.toHaveBeenCalled()
  })
  it('continues after one failure', async () => {
    const deleteMember = vi.fn().mockRejectedValueOnce(new Error('db')).mockResolvedValue(true)
    expect((await setup([profile('a', ago(20)), profile('b', ago(20))], { deleteMember })).deleted).toBe(1)
  })
})

it('finds the CV file in an application', () => {
  expect(cvFiles([{ response: 'Lien: https://x.supabase.co/storage/v1/object/public/cvs/1700_ab1.pdf' }, { response: 'Aucun' }])).toEqual(['1700_ab1.pdf'])
  expect(cvFiles(null)).toEqual([])
})
