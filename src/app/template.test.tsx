import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import Template from './template'

describe('page template', () => {
  it('passes the full height down so /messages can fill the panel', () => {
    const html = renderToStaticMarkup(<Template><p>x</p></Template>)
    expect(html).toMatch(/class="[^"]*\blv-page\b[^"]*"/)
    expect(html).toMatch(/class="[^"]*\bh-full\b[^"]*"/)
  })
})
