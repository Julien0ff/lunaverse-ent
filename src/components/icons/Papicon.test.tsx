import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { Papicon, PAPICON_NAMES } from './Papicon'

describe('Papicon', () => {
  it('renders a decorative currentColor svg by default', () => {
    const html = renderToStaticMarkup(<Papicon name="piggy-bank" />)
    expect(html).toContain('<svg')
    expect(html).toContain('width="20"')
    expect(html).toContain('fill="currentColor"')
    expect(html).toContain('aria-hidden="true"')
    expect(html).not.toContain('black')
  })

  it('is labelled when given a title', () => {
    const html = renderToStaticMarkup(<Papicon name="card" title="Banque" />)
    expect(html).toContain('role="img"')
    expect(html).toContain('aria-label="Banque"')
    expect(html).not.toContain('aria-hidden')
  })

  it('renders every vendored icon', () => {
    expect(PAPICON_NAMES.length).toBeGreaterThanOrEqual(24)
    for (const name of PAPICON_NAMES) {
      expect(() => renderToStaticMarkup(<Papicon name={name} />)).not.toThrow()
    }
  })
})

describe('Papicon markup', () => {
  const KNOWN = new Set(['path', 'circle', 'rect', 'g', 'ellipse', 'line', 'polygon', 'polyline', 'defs', 'clipPath', 'mask'])
  it('only contains real SVG elements (no whitespace-merged tags like <pathd=)', () => {
    for (const name of PAPICON_NAMES) {
      const html = renderToStaticMarkup(<Papicon name={name} />)
      const inner = html.replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '')
      const tags = Array.from(inner.matchAll(/<([a-zA-Z][\w-]*)/g)).map(m => m[1])
      expect(tags.length, name).toBeGreaterThan(0)
      for (const tag of tags) expect(KNOWN.has(tag), `${name}: <${tag}`).toBe(true)
    }
  })
})
