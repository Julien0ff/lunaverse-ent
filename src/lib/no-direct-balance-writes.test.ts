import { readFileSync, readdirSync, statSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const SRC = path.resolve(__dirname, '..')
const ALLOWED = new Set([
  'lib/money.ts',
  // Profile creation sets the starting balance once.
  'app/api/auth/discord/route.ts',
])
// TEMPORARY (chantier 1): the bot is migrated to money.ts in Task 7, which removes this.
const NOT_YET_MIGRATED = /^(lib\/discord-bot\.ts|bot\/)/

// Any insert/update/upsert payload that sets balance or dirty_balance means
// "money moved outside money.ts". Matched across lines.
const WRITE = /\.(update|upsert|insert)\(\s*\[?\s*\{[^}]*?\b(balance|dirty_balance)\s*:/g

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap(name => {
    const p = path.join(dir, name)
    if (statSync(p).isDirectory()) return walk(p)
    return /\.(ts|tsx)$/.test(name) && !/\.test\.ts$/.test(name) ? [p] : []
  })
}

describe('money invariants', () => {
  it('no route writes balance directly', () => {
    const offenders: string[] = []
    for (const file of walk(SRC)) {
      const rel = path.relative(SRC, file)
      if (ALLOWED.has(rel) || NOT_YET_MIGRATED.test(rel)) continue
      const text = readFileSync(file, 'utf8')
      for (const m of text.matchAll(WRITE)) {
        const line = text.slice(0, m.index).split('\n').length
        offenders.push(`${rel}:${line}`)
      }
    }
    expect(offenders, `Direct balance writes:\n${offenders.join('\n')}`).toEqual([])
  })
})
