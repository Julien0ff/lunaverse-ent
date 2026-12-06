import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { Tabs } from './Tabs'
import { Switch } from './Switch'
import { Badge } from './Badge'
import { Field } from './Field'
import { ListRow } from './ListRow'

const noop = () => {}

describe('Tabs', () => {
  it('marks the selected tab for assistive tech', () => {
    const html = renderToStaticMarkup(
      <Tabs label="Sections" value="b" onChange={noop} tabs={[{ id: 'a', label: 'A' }, { id: 'b', label: 'B', icon: 'clock' }]} />,
    )
    expect(html).toContain('role="tablist"')
    expect(html).toContain('aria-label="Sections"')
    expect(html.match(/aria-selected="true"/g)).toHaveLength(1)
    expect(html).toMatch(/aria-selected="true"[^>]*>.*B/)
    expect(html).toContain('<svg')
  })
})

describe('Switch', () => {
  it('is a labelled switch reflecting its state', () => {
    const on = renderToStaticMarkup(<Switch checked label="Alertes" onChange={noop} />)
    expect(on).toContain('role="switch"')
    expect(on).toContain('aria-checked="true"')
    expect(on).toContain('Alertes')
    expect(renderToStaticMarkup(<Switch checked={false} label="x" onChange={noop} />)).toContain('aria-checked="false"')
  })
})

describe('Badge', () => {
  it('uses the tone colour', () => {
    expect(renderToStaticMarkup(<Badge tone="positive">Validé</Badge>)).toContain('text-lv-positive')
    expect(renderToStaticMarkup(<Badge tone="negative">Refusé</Badge>)).toContain('text-lv-negative')
    expect(renderToStaticMarkup(<Badge>Neutre</Badge>)).toContain('Neutre')
  })
})

describe('Field', () => {
  it('ties the label and hint to the control id', () => {
    const html = renderToStaticMarkup(
      <Field id="amount" label="Montant" hint="En euros"><input id="amount" /></Field>,
    )
    expect(html).toContain('for="amount"')
    expect(html).toContain('Montant')
    expect(html).toContain('En euros')
  })
})

describe('ListRow', () => {
  it('renders title, subtitle and trailing content', () => {
    const html = renderToStaticMarkup(<ListRow icon="mail" title="Titre" subtitle="Sous-titre" trailing={<b>42</b>} />)
    expect(html).toContain('Titre')
    expect(html).toContain('Sous-titre')
    expect(html).toContain('<b>42</b>')
  })
  it('becomes a link with href', () => {
    expect(renderToStaticMarkup(<ListRow title="T" href="/x" />)).toContain('href="/x"')
  })
})

describe('Notice', () => {
  it('announces errors as alerts and the rest as status', async () => {
    const { Notice } = await import('./Notice')
    expect(renderToStaticMarkup(<Notice tone="negative">Oups</Notice>)).toContain('role="alert"')
    expect(renderToStaticMarkup(<Notice tone="positive">OK</Notice>)).toContain('role="status"')
  })
})

describe('EmptyBlock', () => {
  it('shows the title and optional action', async () => {
    const { EmptyBlock } = await import('./EmptyBlock')
    const html = renderToStaticMarkup(<EmptyBlock icon="home" title="Rien ici" action={<button>Créer</button>} />)
    expect(html).toContain('Rien ici')
    expect(html).toContain('Créer')
  })
})
