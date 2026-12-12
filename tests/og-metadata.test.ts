import { describe, it, expect } from 'vitest'
import {
  buildArticleMetadata,
  buildArticlesIndexMetadata,
  buildContactMetadata,
  buildHomeMetadata,
  buildRootMetadata,
  type ArticleSeoInput,
} from '@/lib/seo'
import { DEFAULT_OG_IMAGE } from '@/lib/site'

const SITE = 'https://www.memareh.com'

const article: ArticleSeoInput = {
  slug: 'sample-article',
  title: 'عنوان نمونه',
  excerpt: 'خلاصه نمونه',
  featured_image: '/assets/article.jpg',
  featured_image_alt: 'تصویر نمونه',
  published_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-02T00:00:00Z',
  meta_title: null,
  meta_description: null,
  meta_keywords: null,
  og_image: null,
}

const OG_IMAGE = {
  url: DEFAULT_OG_IMAGE,
  width: 1200,
  height: 630,
  alt: 'معماره - خدمات برقکاری',
}

describe('Open Graph completion', () => {
  it('adds the default OG image and listing-specific Twitter metadata to the plain listing', () => {
    const m: any = buildArticlesIndexMetadata(SITE)
    expect(m.openGraph.title).toBe('مقالات برقکاری')
    expect(m.openGraph.images).toEqual([OG_IMAGE])
    expect(m.twitter).toEqual({
      card: 'summary_large_image',
      title: 'مقالات برقکاری',
      description:
        'آموزش‌ها و نکات ایمنی برقکاری ساختمان، عیب‌یابی و نگهداری تاسیسات برقی از معماره.',
      images: [DEFAULT_OG_IMAGE],
    })
  })

  it('keeps pagination canonical policy while adding complete social metadata', () => {
    const m: any = buildArticlesIndexMetadata(SITE, { page: 2 })
    expect(m.alternates.canonical).toBe(`${SITE}/articles?page=2`)
    expect(m.openGraph.url).toBe(`${SITE}/articles?page=2`)
    expect(m.openGraph.images).toEqual([OG_IMAGE])
    expect(m.twitter.title).toBe('مقالات برقکاری')
    expect(m.robots).toEqual({ index: true, follow: true })
  })

  it('keeps filtered listing noindex and canonical while adding complete social metadata', () => {
    const m: any = buildArticlesIndexMetadata(SITE, { category: 'safety_tips' })
    expect(m.alternates.canonical).toBe(`${SITE}/articles`)
    expect(m.robots).toEqual({ index: false, follow: true })
    expect(m.openGraph.images).toEqual([OG_IMAGE])
    expect(m.twitter.title).toBe('مقالات برقکاری')
  })

  it('uses contact-specific social text and the default image', () => {
    const m: any = buildContactMetadata(SITE)
    expect(m.openGraph.title).toBe('تماس با معماره')
    expect(m.openGraph.url).toBe(`${SITE}/contact-us`)
    expect(m.openGraph.images).toEqual([OG_IMAGE])
    expect(m.twitter).toEqual({
      card: 'summary_large_image',
      title: 'تماس با معماره',
      description: `تماس با برقکار معماره در تهران. خدمات اضطراری ۲۴ ساعته.`,
      images: [DEFAULT_OG_IMAGE],
    })
  })

  it('preserves homepage and article social metadata exactly', () => {
    const home: any = buildHomeMetadata(SITE)
    expect(home.alternates.canonical).toBe(SITE)
    expect(home.openGraph.url).toBe(SITE)
    expect(home.openGraph.images).toEqual([OG_IMAGE])
    expect(home.twitter.images).toEqual([DEFAULT_OG_IMAGE])

    const art: any = buildArticleMetadata(article, SITE)
    expect(art.openGraph.images[0].url).toBe(`${SITE}/assets/article.jpg`)
    expect(art.twitter.images).toEqual([`${SITE}/assets/article.jpg`])

    const root: any = buildRootMetadata(SITE)
    expect(root.alternates?.canonical).toBeUndefined()
    expect(root.openGraph.url).toBeUndefined()
  })
})
