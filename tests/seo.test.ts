import { describe, it, expect } from 'vitest'
import type { ArticleRow } from '../src/types/database.types'
import {
  buildArticleMetadata,
  buildArticleJsonLd,
  buildBreadcrumbJsonLd,
  buildSiteStructuredData,
  buildRootMetadata,
  buildHomeMetadata,
  buildPrivateMetadata,
  buildArticlesIndexMetadata,
  buildContactMetadata,
  buildRobots,
  buildPublicSitemap,
  buildPublicRedirects,
  absoluteImageUrl,
  organizationId,
  organizationLogoUrl,
  pickFeaturedImageAlt,
} from '../src/lib/seo'
import { SITE_PHONE_E164 } from '../src/lib/site'
import { articlePublicUrl } from '../src/lib/article-urls'

const SITE = 'https://www.memareh.com'

function baseArticle(overrides: Partial<ArticleRow> = {}): ArticleRow {
  return {
    id: 'id-1',
    title: 'عنوان مقاله',
    slug: 'sample-slug',
    excerpt: 'خلاصه مقاله',
    content: null,
    featured_image: null,
    featured_image_alt: null,
    category: null,
    author_id: null,
    author_name: null,
    allow_comments: null,
    status: 'published',
    meta_title: null,
    meta_description: null,
    meta_keywords: null,
    og_image: null,
    custom_css: null,
    reading_time: null,
    view_count: null,
    is_featured: null,
    video_url: null,
    scheduled_at: null,
    published_at: '2026-01-01T00:00:00Z',
    created_at: null,
    updated_at: '2026-02-01T00:00:00Z',
    ...overrides,
  }
}

describe('seo: meta title priority', () => {
  it('prefers meta_title over title', () => {
    const m = buildArticleMetadata(
      baseArticle({ meta_title: 'سئو تایتل', title: 'عنوان' }),
      SITE,
    )
    expect(m.title).toBe('سئو تایتل')
  })

  it('falls back to title when meta_title empty', () => {
    const m = buildArticleMetadata(
      baseArticle({ meta_title: '', title: 'عنوان' }),
      SITE,
    )
    expect(m.title).toBe('عنوان')
  })

  it('falls back to site suffix when both missing', () => {
    const m = buildArticleMetadata(baseArticle({ title: '', meta_title: '' }), SITE)
    expect(m.title).toContain('معماره')
  })
})

describe('seo: meta description priority', () => {
  it('prefers meta_description over excerpt', () => {
    const m = buildArticleMetadata(
      baseArticle({ meta_description: 'توضیح سئو', excerpt: 'خلاصه' }),
      SITE,
    )
    expect(m.description).toBe('توضیح سئو')
  })

  it('falls back to excerpt when meta_description empty/blank', () => {
    const m = buildArticleMetadata(
      baseArticle({ meta_description: '   ', excerpt: 'خلاصه' }),
      SITE,
    )
    expect(m.description).toBe('خلاصه')
  })
})

describe('seo: meta keywords', () => {
  it('wires meta_keywords array when present', () => {
    const m = buildArticleMetadata(
      baseArticle({ meta_keywords: ['برقکار', 'تهران'] }),
      SITE,
    )
    expect(m.keywords).toEqual(['برقکار', 'تهران'])
  })

  it('omits keywords when empty/null', () => {
    const m = buildArticleMetadata(baseArticle({ meta_keywords: null }), SITE)
    expect(m.keywords).toBeUndefined()
  })
})

describe('seo: canonical url is derived from slug only', () => {
  it('generates a self-referencing canonical from siteUrl + slug', () => {
    const m = buildArticleMetadata(baseArticle({ slug: 'bar' }), SITE)
    expect(m.alternates?.canonical).toBe('https://www.memareh.com/articles/bar')
    expect(m.openGraph?.url).toBe('https://www.memareh.com/articles/bar')
  })
})

describe('seo: og image fallback chain', () => {
  it('absolute og_image (storage) is used as-is', () => {
    const storage = 'https://xyz.supabase.co/storage/v1/object/public/x.jpg'
    const m = buildArticleMetadata(baseArticle({ og_image: storage }), SITE)
    expect((m.openGraph?.images as any)[0].url).toBe(storage)
  })

  it('falls back to featured_image when og_image empty', () => {
    const featured = 'https://xyz.supabase.co/storage/v1/object/public/feat.jpg'
    const m = buildArticleMetadata(
      baseArticle({ og_image: '', featured_image: featured }),
      SITE,
    )
    expect((m.openGraph?.images as any)[0].url).toBe(featured)
  })

  it('falls back to site default when both empty', () => {
    const m = buildArticleMetadata(
      baseArticle({ og_image: '', featured_image: '' }),
      SITE,
    )
    expect((m.openGraph?.images as any)[0].url).toBe(
      'https://www.memareh.com/assets/logo/cover-image.jpg',
    )
  })

  it('featured_image_alt used as image alt when present', () => {
    const m = buildArticleMetadata(
      baseArticle({ featured_image_alt: 'آلت تصویر' }),
      SITE,
    )
    expect((m.openGraph?.images as any)[0].alt).toBe('آلت تصویر')
  })

  it('image alt falls back to title when alt empty', () => {
    const m = buildArticleMetadata(
      baseArticle({ featured_image_alt: '', title: 'عنوان' }),
      SITE,
    )
    expect((m.openGraph?.images as any)[0].alt).toBe('عنوان')
  })

  it('absoluteImageUrl passes through absolute and prefixes relative', () => {
    expect(absoluteImageUrl('https://a.com/x.png', SITE)).toBe('https://a.com/x.png')
    expect(absoluteImageUrl('/foo.png', SITE)).toBe('https://www.memareh.com/foo.png')
    expect(absoluteImageUrl('', SITE)).toBe(
      'https://www.memareh.com/assets/logo/cover-image.jpg',
    )
  })
})

describe('seo: structured data', () => {
  it('Article JSON-LD has required fields + references shared org @id', () => {
    const ld = buildArticleJsonLd(
      baseArticle({ meta_title: 'سئو', excerpt: 'خلاصه' }),
      SITE,
    )
    expect(ld['@type']).toBe('Article')
    expect(ld.headline).toBe('سئو')
    expect(ld.url).toBe('https://www.memareh.com/articles/sample-slug')
    expect(ld.mainEntityOfPage).toEqual({
      '@type': 'WebPage',
      '@id': 'https://www.memareh.com/articles/sample-slug',
    })
    expect((ld.author as any)['@id']).toBe(organizationId(SITE))
    expect((ld.publisher as any)['@id']).toBe(organizationId(SITE))
    expect(ld.datePublished).toBe('2026-01-01T00:00:00Z')
    expect(ld.dateModified).toBe('2026-02-01T00:00:00Z')
    expect(ld.inLanguage).toBe('fa-IR')
  })

  it('BreadcrumbList has Home -> Articles index -> Article', () => {
    const bc = buildBreadcrumbJsonLd(baseArticle({ title: 'مقاله' }), SITE) as any
    expect(bc['@type']).toBe('BreadcrumbList')
    expect(bc.itemListElement).toHaveLength(3)
    expect(bc.itemListElement[0].name).toBe('خانه')
    expect(bc.itemListElement[0].item).toBe(SITE)
    expect(bc.itemListElement[1].name).toBe('مقالات')
    expect(bc.itemListElement[1].item).toBe(`${SITE}/articles`)
    expect(bc.itemListElement[2].name).toBe('مقاله')
  })

  it('all article URL consumers share one derived URL', () => {
    const a = baseArticle({ slug: 'consistent-slug' })
    const expected = articlePublicUrl(SITE, a.slug)
    const metadata = buildArticleMetadata(a, SITE)
    const jsonLd = buildArticleJsonLd(a, SITE) as any
    const breadcrumb = buildBreadcrumbJsonLd(a, SITE) as any
    const sitemap = buildPublicSitemap(SITE, [
      { slug: 'consistent-slug', updated_at: a.updated_at },
    ])

    expect(expected).toBe('https://www.memareh.com/articles/consistent-slug')
    expect(metadata.alternates?.canonical).toBe(expected)
    expect(metadata.openGraph?.url).toBe(expected)
    expect(jsonLd.url).toBe(expected)
    expect(jsonLd.mainEntityOfPage['@id']).toBe(expected)
    expect(breadcrumb.itemListElement[2].item).toBe(expected)
    expect(sitemap.map((e) => e.url)).toContain(expected)
  })
})

describe('seo: site graph + listing + private + sitemap', () => {
  it('site JSON-LD is Electrician with phone, Tehran, and a PNG logo', () => {
    const data = buildSiteStructuredData(SITE) as any
    const org = data['@graph'][0]
    expect(org['@type']).toEqual(['Organization', 'Electrician'])
    expect(org.telephone).toBe(SITE_PHONE_E164)
    expect(org.areaServed).toEqual({ '@type': 'City', name: 'تهران' })
    expect(org.logo.url).toBe(organizationLogoUrl(SITE))
    expect(org.logo.url).toMatch(/\.png$/)
  })

  it('homepage metadata has a canonical and matching OG/Twitter titles', () => {
    const m = buildHomeMetadata(SITE)
    expect(m.alternates?.canonical).toBe(SITE)
    expect(m.openGraph?.url).toBe(SITE)
    expect(m.title).toBe(m.openGraph?.title)
    expect(m.title).toBe(m.twitter?.title)

    // Site-wide defaults must not leak the homepage identity to 404/private pages.
    const root = buildRootMetadata(SITE)
    expect(root.alternates?.canonical).toBeUndefined()
    expect(root.openGraph?.url).toBeUndefined()
  })

  it('root metadata uses only the lightweight PNG favicon and Apple touch icon', () => {
    const m = buildRootMetadata(SITE)
    const icons = m.icons
    if (!icons || typeof icons === 'string' || Array.isArray(icons) || icons instanceof URL) {
      throw new Error('root metadata must define icon descriptors')
    }
    expect(Array.isArray(icons.icon) ? icons.icon : [icons.icon]).toEqual([
      { url: '/assets/logo/favicon-32x32.png', sizes: '32x32', type: 'image/png' },
    ])
    expect(Array.isArray(icons.apple) ? icons.apple : [icons.apple]).toEqual([
      { url: '/assets/logo/apple-touch-icon.png', sizes: '180x180', type: 'image/png' },
    ])
    expect(icons.shortcut).toBeUndefined()
    expect(JSON.stringify(icons)).not.toContain('favicon.svg')
  })

  it('private pages are noindex', () => {
    const m = buildPrivateMetadata('ورود')
    expect(m.robots).toEqual({ index: false, follow: false })
  })

  it('articles index has its own title and canonical; filters are noindex', () => {
    const plain = buildArticlesIndexMetadata(SITE)
    expect(plain.title).toBe('مقالات برقکاری')
    expect(plain.alternates?.canonical).toBe(`${SITE}/articles`)
    expect(plain.robots).toEqual({ index: true, follow: true })

    const filtered = buildArticlesIndexMetadata(SITE, { category: 'safety_tips' })
    expect(filtered.alternates?.canonical).toBe(`${SITE}/articles`)
    expect(filtered.robots).toEqual({ index: false, follow: true })
  })

  it('contact page is indexable with a stable canonical', () => {
    const m = buildContactMetadata(SITE)
    expect(m.alternates?.canonical).toBe(`${SITE}/contact-us`)
    expect(m.robots).toEqual({ index: true, follow: true })
  })

  it('robots disallows only admin/api and points at the sitemap', () => {
    const r = buildRobots(SITE)
    expect(r.sitemap).toBe(`${SITE}/sitemap.xml`)
    const rules = Array.isArray(r.rules) ? r.rules : [r.rules]
    expect(rules).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          userAgent: '*',
          disallow: expect.arrayContaining(['/admin', '/api']),
        }),
      ]),
    )
    const disallow = rules.flatMap((rule) =>
      Array.isArray(rule.disallow) ? rule.disallow : rule.disallow ? [rule.disallow] : [],
    )
    expect(disallow).not.toContain('/login')
    expect(disallow).not.toContain('/register')
    expect(disallow).not.toContain('/profile')
  })

  it('sitemap includes /contact-us and /privacy exactly once and preserves valid article entries', () => {
    const entries = buildPublicSitemap(SITE, [
      { slug: 'a', updated_at: '2026-01-15T00:00:00Z' },
      { slug: 'brghkar-fori-tehran       ', updated_at: '2026-01-16T00:00:00Z' },
      { slug: '', updated_at: null },
    ])
    const urls = entries.map((e) => e.url)
    expect(urls).toEqual([SITE, `${SITE}/articles`, `${SITE}/contact-us`, `${SITE}/privacy`, `${SITE}/articles/a`])
    expect(urls.filter((u) => u === `${SITE}/contact-us`)).toHaveLength(1)
    expect(urls.filter((u) => u === `${SITE}/privacy`)).toHaveLength(1)
    expect(entries[0].lastModified).toEqual(new Date('2026-01-15T00:00:00Z'))
    expect(entries[2].lastModified).toBeUndefined()
    expect(entries[3].lastModified).toBeUndefined()
    expect(entries[4].lastModified).toEqual(new Date('2026-01-15T00:00:00Z'))
  })

  it('permanently redirects legacy /index.html to the canonical homepage', () => {
    expect(buildPublicRedirects()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          source: '/index.html',
          destination: '/',
          permanent: true,
        }),
      ]),
    )
  })

  it('permanently redirects the replaced Moshirieh article slug to its live replacement', () => {
    expect(buildPublicRedirects()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          source:
            '/articles/brghkarbrghkar-mshirih-aazam-fvri-brghkar-rfa-atsali-brgh-khrabi-tlfn-nsbiat-brghkari',
          destination: '/articles/barghkar-moshiriyeh-tehran-ezaam-fori-raf-etesali',
          permanent: true,
        }),
      ]),
    )
  })

  it('featured image alt prefers featured_image_alt over title', () => {
    expect(
      pickFeaturedImageAlt({ featured_image_alt: 'آلت', title: 'عنوان' }),
    ).toBe('آلت')
    expect(pickFeaturedImageAlt({ featured_image_alt: '', title: 'عنوان' })).toBe(
      'عنوان',
    )
  })
})

describe('seo: invalid slug fails fast', () => {
  it('rejects whitespace-only slugs instead of publishing a malformed canonical', () => {
    expect(() =>
      buildArticleMetadata(baseArticle({ slug: '   ' }), SITE),
    ).toThrow(/invalid article slug/)
  })

  it('handles missing dates without throwing', () => {
    const m = buildArticleMetadata(
      baseArticle({ published_at: null, updated_at: null }),
      SITE,
    )
    expect(m.alternates?.canonical).toBe(
      'https://www.memareh.com/articles/sample-slug',
    )
  })
})
