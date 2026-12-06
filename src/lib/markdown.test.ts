import { describe, expect, it } from 'vitest'
import { renderMarkdown } from './markdown'

describe('renderMarkdown', () => {
  it('escapes raw HTML so a post cannot inject markup', () => {
    const out = renderMarkdown('<img src=x onerror="alert(1)">')
    expect(out).not.toContain('<img')
    expect(out).toContain('&lt;img')
  })
  it('still renders bold, code and quotes', () => {
    expect(renderMarkdown('**a**')).toBe('<strong>a</strong>')
    expect(renderMarkdown('`x`')).toBe('<code class="discord-code">x</code>')
    expect(renderMarkdown('> hi')).toBe('<blockquote class="discord-quote">hi</blockquote>')
  })
})
