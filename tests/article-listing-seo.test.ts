import { describe, it, expect } from 'vitest'
import { buildArticlesIndexMetadata } from '../src/lib/seo'

const SITE = 'https://www.memareh.com'

describe('articles listing SEO (pagination + filters)', () => {
  it('page one of the plain listing stays self-canonical and indexable', () => {
    const m = buildArticlesIndexMetadata(SITE, { page: 1, pageSize: 10 })
    expect(m.robots).toEqual({ index: true, follow: true })
    expect(m.alternates?.canonical).toBe(`${SITE}/articles`)
  })

  it('unfiltered pagination pages are self-canonical and stay indexable', () => {
    const m = buildArticlesIndexMetadata(SITE, { page: 2, pageSize: 10 })
    expect(m.robots).toEqual({ index: true, follow: true })
    expect(m.alternates?.canonical).toBe(`${SITE}/articles?page=2`)
  })

  it('category, search, sort and non-default page sizes stay noindex,follow', () => {
    const category = buildArticlesIndexMetadata(SITE, { category: 'tehran-north' })
    expect(category.robots).toEqual({ index: false, follow: true })
    expect(category.alternates?.canonical).toBe(`${SITE}/articles`)

    const search = buildArticlesIndexMetadata(SITE, { q: 'فیوز' })
    expect(search.robots).toEqual({ index: false, follow: true })

    const sort = buildArticlesIndexMetadata(SITE, { sort: 'popular' })
    expect(sort.robots).toEqual({ index: false, follow: true })

    const pageSize = buildArticlesIndexMetadata(SITE, { pageSize: 20 })
    expect(pageSize.robots).toEqual({ index: false, follow: true })
  })

  it('out-of-range pages never become indexable empty listings', () => {
    const m = buildArticlesIndexMetadata(SITE, { page: 99, pageSize: 10, outOfRange: true })
    expect(m.robots).toEqual({ index: false, follow: true })
  })
})
