import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const ROOT = path.resolve(__dirname, '../..')
const read = (p: string) => readFileSync(path.join(ROOT, p), 'utf8')
const squash = (s: string) => s.replace(/\s+/g, '')

describe('design tokens', () => {
  it('defines the validated palette', () => {
    const css = read('src/styles/tokens.css')
    expect(css).toMatch(/--lv-bg:\s*#0b0b10/)
    expect(css).toMatch(/--lv-panel:\s*#14141b/)
    expect(css).toMatch(/--lv-card:\s*#1c1c25/)
    expect(css).toMatch(/--lv-muted:\s*#8b8c99/)
  })

  it('uses the logo gradient', () => {
    expect(squash(read('src/styles/tokens.css'))).toContain(
      squash('--lv-gradient: linear-gradient(135deg, #000044 0%, #0a1590 55%, #3346ff 100%)'),
    )
  })

  it('switches motion off under reduced motion', () => {
    expect(read('src/styles/tokens.css')).toContain('@media (prefers-reduced-motion: reduce)')
  })

  it('has a single theme', () => {
    expect(existsSync(path.join(ROOT, 'src/app/themes.css'))).toBe(false)
  })

  it('exposes lv colours to Tailwind', () => {
    // eslint-disable-next-line
    const cfg = require(path.join(ROOT, 'tailwind.config.js'))
    expect(cfg.theme.extend.colors.lv.card).toBe('var(--lv-card)')
  })
})

describe('motion never leaves a transform behind', () => {
  // A filled `both` animation keeps transform: matrix(...) after it ends, which makes
  // the wrapper the containing block of every position:fixed modal inside a page.
  it('page, card and sheet entrances fill backwards only', () => {
    const css = read('src/styles/tokens.css')
    for (const cls of ['lv-page', 'lv-rise', 'lv-sheet']) {
      const rule = css.match(new RegExp(`\\.${cls}\\s*\\{([^}]*)\\}`))?.[1] ?? ''
      expect(rule, cls).toMatch(/animation:[^;]*\bbackwards\b/)
      expect(rule, cls).not.toMatch(/\bboth\b/)
    }
  })
})
