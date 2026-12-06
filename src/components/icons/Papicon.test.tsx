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
    expect(PAPICON_NAMES).toHaveLength(24)
    for (const name of PAPICON_NAMES) {
      expect(() => renderToStaticMarkup(<Papicon name={name} />)).not.toThrow()
    }
  })
})
