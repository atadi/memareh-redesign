import { describe, it, expect } from 'vitest'
import { buildContactMetadata, organizationId } from '@/lib/seo'
import { buildContactStructuredData } from '@/lib/contact-structured-data'

const SITE = 'https://www.memareh.com'

describe('contact page SEO', () => {
  it('reuses the canonical contact metadata', () => {
    const m = buildContactMetadata(SITE)
    expect(m.title).toBe('تماس با معماره')
    expect(m.alternates?.canonical).toBe(`${SITE}/contact-us`)
    expect(m.openGraph?.url).toBe(`${SITE}/contact-us`)
    expect(m.robots).toEqual({ index: true, follow: true })
  })

  it('adds minimal ContactPage + BreadcrumbList data referencing the existing entity', () => {
    const data = buildContactStructuredData(SITE) as any
    expect(data['@context']).toBe('https://schema.org')
    const graph = data['@graph']
    expect(graph).toHaveLength(2)

    const page = graph.find((n: any) => n['@type'] === 'ContactPage')
    expect(page['@id']).toBe(`${SITE}/contact-us#contactpage`)
    expect(page.url).toBe(`${SITE}/contact-us`)
    expect(page.name).toBe('تماس با معماره')
    expect(page.inLanguage).toBe('fa-IR')
    expect(page.mainEntity).toEqual({ '@id': organizationId(SITE) })
    // telephone/areaServed live on the global Organization/Electrician entity
    // (SiteStructuredData), not on the ContactPage node.
    expect(page.telephone).toBeUndefined()
    expect(page.areaServed).toBeUndefined()

    const breadcrumb = graph.find((n: any) => n['@type'] === 'BreadcrumbList')
    expect(breadcrumb['@id']).toBe(`${SITE}/contact-us#breadcrumb`)
    expect(breadcrumb.itemListElement.map((i: any) => i.name)).toEqual(['خانه', 'تماس با معماره'])
    expect(breadcrumb.itemListElement[1].item).toBe(`${SITE}/contact-us`)

    // The global Organization/Electrician entity must not be duplicated here.
    expect(JSON.stringify(graph)).not.toContain('"Organization"')
    expect(JSON.stringify(graph)).not.toContain('"Electrician"')
  })
})
