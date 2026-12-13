import { describe, it, expect } from 'vitest'
import { validateArticleLinks } from '@/lib/article-link-validation'
import { buildPublicRedirects } from '@/lib/public-redirects'

const SITE = 'https://www.memareh.com'
const catalog = {
  published: [
    'barghkar-mojtama-maskoni-tehran',
    'nasb-service-cooler-abi-tehran',
    'stablizer-chist',
    'nasb-taviz-priz-va-kilid-bargh-tehran',
  ],
  unpublished: ['draft-one'],
}
const redirects = buildPublicRedirects()

function validate(
  html: string,
  overrides: Partial<Parameters<typeof validateArticleLinks>[0]> = {},
) {
  return validateArticleLinks({
    html,
    ownSlug: 'stablizer-chist',
    nextStatus: 'published',
    catalog,
    redirects,
    ...overrides,
  })
}

describe('article link validation', () => {
  it('accepts valid published article links, public routes and fragments', () => {
    const r = validate(
      [
        `<a href="${SITE}/articles/barghkar-mojtama-maskoni-tehran">x</a>`,
        `<a href="http://www.memareh.com/articles/stablizer-chist">x</a>`,
        `<a href="/articles/nasb-service-cooler-abi-tehran#intro">x</a>`,
        `<a href="${SITE}/articles?page=2">x</a>`,
        `<a href="/contact-us?ref=x#top">x</a>`,
        `<a href="/">x</a>`,
      ].join(''),
    )
    expect(r.blocked).toBe(false)
    expect(r.errors).toHaveLength(0)
  })

  it('blocks a nonexistent article destination and suggests a near match', () => {
    const r = validate(
      `<a href="${SITE}/articles/barghkar-mojtama-maskooni-tehran">x</a>`,
    )
    expect(r.blocked).toBe(true)
    expect(r.errors).toHaveLength(1)
    expect(r.errors[0].code).toBe('invalid-article')
    expect(r.errors[0].suggestedHref).toBe(
      `${SITE}/articles/barghkar-mojtama-maskoni-tehran`,
    )
    expect(r.errors[0].message_fa).toContain('barghkar-mojtama-maskooni-tehran')
  })

  it('blocks unpublished article destinations', () => {
    const r = validate(`<a href="/articles/draft-one">x</a>`)
    expect(r.blocked).toBe(true)
    expect(r.errors[0].code).toBe('unpublished-article')
  })

  it('blocks unknown internal routes without treating external links as issues', () => {
    const r = validate(
      `<a href="/nonexistent-route">x</a><a href="https://example.com/x">external</a>`,
    )
    expect(r.errors).toHaveLength(1)
    expect(r.errors[0].code).toBe('unknown-route')
  })

  it('warns for known permanent redirects and verifies their destination', () => {
    const r = validate(
      `<a href="${SITE}/articles/nasb-taviz-priz-kelid-bargh">x</a>`,
    )
    expect(r.blocked).toBe(false)
    expect(r.errors).toHaveLength(0)
    expect(r.warnings[0].code).toBe('redirect-link')
    expect(r.warnings[0].suggestedHref).toBe(
      `${SITE}/articles/nasb-taviz-priz-va-kilid-bargh-tehran`,
    )
  })

  it('warns for article self-links', () => {
    const r = validate(
      `<a href="${SITE}/articles/stablizer-chist">x</a><a href="/articles/stablizer-chist?q=1#x">y</a>`,
    )
    expect(r.blocked).toBe(false)
    expect(r.errors).toHaveLength(0)
    expect(r.warnings).toHaveLength(2)
    expect(r.warnings.every((w) => w.code === 'self-link')).toBe(true)
  })

  it('keeps legacy invalid links as warnings on an existing published article', () => {
    const html = `<a href="/articles/barghkar-mojtama-maskooni-tehran">x</a>`
    const r = validate(html, {
      nextStatus: 'published',
      originalHtml: html,
      isExistingPublished: true,
    })
    expect(r.blocked).toBe(false)
    expect(r.errors).toHaveLength(0)
    expect(r.warnings[0].code).toBe('legacy-invalid-link')
  })

  it('blocks newly introduced invalid links on an existing published article', () => {
    const r = validate(
      `<a href="/articles/barghkar-mojtama-maskooni-tehran">x</a>`,
      { originalHtml: '<p>بدون لینک</p>', isExistingPublished: true },
    )
    expect(r.blocked).toBe(true)
    expect(r.errors[0].code).toBe('invalid-article')
  })

  it('blocks additional occurrences of an existing invalid link', () => {
    const html = `<a href="/articles/barghkar-mojtama-maskooni-tehran">x</a>`
    const r = validate(
      `${html}${html}`,
      { originalHtml: html, isExistingPublished: true },
    )
    expect(r.blocked).toBe(true)
    expect(r.errors[0].code).toBe('increased-invalid-link')
  })

  it('blocks unchanged invalid links during draft-to-published transition', () => {
    const html = `<a href="/articles/barghkar-mojtama-maskooni-tehran">x</a>`
    const r = validate(html, {
      nextStatus: 'published',
      originalHtml: html,
      isExistingPublished: false,
    })
    expect(r.blocked).toBe(true)
    expect(r.errors[0].code).toBe('invalid-article')
  })

  it('keeps draft saving available with invalid links', () => {
    const r = validate(
      `<a href="/articles/barghkar-mojtama-maskooni-tehran">x</a>`,
      { nextStatus: 'draft' },
    )
    expect(r.blocked).toBe(false)
    expect(r.errors).toHaveLength(0)
    expect(r.warnings[0].code).toBe('invalid-article')
  })

  describe('relative URL resolution', () => {
    it('resolves document-relative hrefs against the actual article URL', () => {
      const r = validate(
        `<a href="barghkar-mojtama-maskoni-tehran">x</a><a href="../articles/nasb-service-cooler-abi-tehran">y</a>`,
      )
      console.log('DEBUG_RELATIVE', JSON.stringify(r))
      expect(r.blocked).toBe(false)
      expect(r.errors).toHaveLength(0)
    })

    it('preserves root-relative, absolute, protocol-relative and fragment-only hrefs', () => {
      const r = validate(
        [
          `<a href="/articles/nasb-service-cooler-abi-tehran">x</a>`,
          `<a href="${SITE}/articles/stablizer-chist">x</a>`,
          `<a href="//www.memareh.com/articles/stablizer-chist">x</a>`,
          `<a href="#section">x</a>`,
        ].join(''),
      )
      expect(r.blocked).toBe(false)
      expect(r.errors).toHaveLength(0)
      expect(r.checkedLinks).toBe(4)
    })
  })

  describe('invalid redirect destinations', () => {
    const redirect = {
      source: '/articles/legacy-x',
      destination: '/articles/missing-x',
      permanent: true,
    }

    it('blocks a redirect reference with a missing destination on publication', () => {
      const r = validate(
        `<a href="/articles/legacy-x">x</a>`,
        {
          redirects: [redirect],
          catalog: { published: ['stablizer-chist'], unpublished: [] },
        },
      )
      expect(r.blocked).toBe(true)
      expect(r.errors).toHaveLength(1)
      expect(r.errors[0].code).toBe('invalid-redirect-destination')
      expect(r.errors[0].href).toBe('/articles/legacy-x')
      expect(r.warnings.every((w) => w.code !== 'redirect-link')).toBe(true)
    })

    it('keeps a redirect reference as a warning when its destination is published', () => {
      const r = validate(
        `<a href="/articles/legacy-x">x</a>`,
        {
          redirects: [{ ...redirect, destination: '/articles/stablizer-chist' }],
          catalog: { published: ['stablizer-chist'], unpublished: [] },
        },
      )
      expect(r.blocked).toBe(false)
      expect(r.errors).toHaveLength(0)
      expect(r.warnings[0].code).toBe('redirect-link')
    })

    it('keeps a missing redirect destination as a warning on draft save', () => {
      const r = validate(
        `<a href="/articles/legacy-x">x</a>`,
        {
          nextStatus: 'draft',
          redirects: [redirect],
          catalog: { published: ['stablizer-chist'], unpublished: [] },
        },
      )
      expect(r.blocked).toBe(false)
      expect(r.errors).toHaveLength(0)
      expect(r.warnings[0].code).toBe('invalid-redirect-destination')
    })

    it('keeps an unchanged missing redirect destination as a legacy warning', () => {
      const html = `<a href="/articles/legacy-x">x</a>`
      const r = validate(html, {
        redirects: [redirect],
        catalog: { published: ['stablizer-chist'], unpublished: [] },
        originalHtml: html,
        isExistingPublished: true,
      })
      expect(r.blocked).toBe(false)
      expect(r.errors).toHaveLength(0)
      expect(r.warnings[0].code).toBe('legacy-invalid-link')
    })

    it('blocks an increased missing redirect destination occurrence', () => {
      const html = `<a href="/articles/legacy-x">x</a>`
      const r = validate(`${html}${html}`, {
        redirects: [redirect],
        catalog: { published: ['stablizer-chist'], unpublished: [] },
        originalHtml: html,
        isExistingPublished: true,
      })
      expect(r.blocked).toBe(true)
      expect(r.errors[0].code).toBe('increased-invalid-link')
    })
  })

  describe('occurrence counting', () => {
    const html = `<a href="/articles/barghkar-mojtama-maskooni-tehran">x</a>`

    it('does not count URL substrings outside anchors as prior defects', () => {
      const r = validate(html, {
        originalHtml:
          '<p>متن: /articles/barghkar-mojtama-maskooni-tehran و data-x="/articles/barghkar-mojtama-maskooni-tehran"</p>',
        isExistingPublished: true,
      })
      expect(r.blocked).toBe(true)
      expect(r.errors[0].code).toBe('invalid-article')
    })

    it('counts anchor hrefs in the original content only once per occurrence', () => {
      const r = validate(html, {
        originalHtml: html,
        isExistingPublished: true,
      })
      expect(r.blocked).toBe(false)
      expect(r.warnings[0].code).toBe('legacy-invalid-link')
    })
  })
})
