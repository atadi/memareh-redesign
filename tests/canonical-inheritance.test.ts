import { describe, it, expect } from 'vitest'
import {
  buildArticleMetadata,
  buildArticlesIndexMetadata,
  buildContactMetadata,
  buildHomeMetadata,
  buildPrivateMetadata,
  buildPublicRedirects,
  buildRootMetadata,
  buildPublicSitemap,
  type ArticleSeoInput,
} from '@/lib/seo'

const SITE = 'https://www.memareh.com'

const article: ArticleSeoInput = {
  slug: 'sample-article',
  title: 'عنوان نمونه',
  excerpt: 'خلاصه نمونه',
  featured_image: null,
  featured_image_alt: null,
  published_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-02T00:00:00Z',
  meta_title: null,
  meta_description: null,
  meta_keywords: null,
  og_image: null,
}

describe('canonical metadata inheritance', () => {
  it('preserves the existing homepage canonical, OG URL, title and description', () => {
    const m = buildHomeMetadata(SITE)
    expect(m.alternates?.canonical).toBe(SITE)
    expect(m.openGraph?.url).toBe(SITE)
    expect(m.title).toBe('معماره - خدمات برقکاری حرفه‌ای و مطمئن')
    expect(m.description).toBe(
      'دسترسی سریع به تکنسین برقکار در تهران. خدمات اضطراری ۲۴ ساعته، نصب، تعمیر و نگهداری تاسیسات برقی با کیفیت و سرعت.',
    )
    expect(m.robots).toEqual({ index: true, follow: true })
  })

  it('site-wide defaults no longer emit a canonical or homepage OG URL', () => {
    const m = buildRootMetadata(SITE)
    expect(m.alternates?.canonical).toBeUndefined()
    expect(m.openGraph?.url).toBeUndefined()
    expect(m.openGraph?.title).toBe(m.title)
    expect(m.openGraph?.images).toHaveLength(1)
  })

  it('private routes stay noindex and do not inherit homepage identity URLs', () => {
    const m = buildPrivateMetadata('ورود')
    expect(m.robots).toEqual({ index: false, follow: false })
    expect(m.alternates?.canonical).toBeUndefined()
    expect(m.openGraph?.url).toBeUndefined()
  })

  it('keeps canonicals unchanged on all valid public page types', () => {
    expect(buildArticleMetadata(article, SITE).alternates?.canonical).toBe(`${SITE}/articles/sample-article`)
    expect(buildContactMetadata(SITE).alternates?.canonical).toBe(`${SITE}/contact-us`)
    expect(buildArticlesIndexMetadata(SITE).alternates?.canonical).toBe(`${SITE}/articles`)
    expect(buildArticlesIndexMetadata(SITE, { page: 2 }).alternates?.canonical).toBe(`${SITE}/articles?page=2`)
    expect(buildArticlesIndexMetadata(SITE, { category: 'safety_tips' }).robots).toEqual({
      index: false,
      follow: true,
    })
  })

  it('leaves sitemap and permanent redirects untouched', () => {
    const urls = buildPublicSitemap(SITE, [{ slug: 'a', updated_at: null }]).map((e) => e.url)
    expect(urls).toEqual([SITE, `${SITE}/articles`, `${SITE}/contact-us`, `${SITE}/privacy`, `${SITE}/articles/a`])
    expect(buildPublicRedirects()).toHaveLength(13)
  })
})
