import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  classifyPageType,
  extractArticleSlug,
  isBusinessTelephoneHref,
  isBusinessWhatsAppHref,
  isPublicContactPath,
  matchContactHref,
  trackContactInteraction,
} from '@/lib/analytics'

const gtag = vi.fn()

afterEach(() => {
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
  gtag.mockReset()
  delete (globalThis as any).window
})

function stubGtag(fn: unknown = gtag) {
  ;(globalThis as any).window = { gtag: fn }
}

const phoneInput = {
  channel: 'phone' as const,
  location: 'article_body' as const,
  pageType: 'article' as const,
}

describe('business contact destination recognition', () => {
  it('recognizes the international business number', () => {
    expect(isBusinessTelephoneHref('tel:+989126769048')).toBe(true)
    expect(matchContactHref('tel:+989126769048')).toBe('phone')
  })

  it('recognizes the local business number', () => {
    expect(isBusinessTelephoneHref('tel:09126769048')).toBe(true)
  })

  it('recognizes supported formatting variations (00 prefix, spaces, hyphens, parentheses, Persian digits)', () => {
    expect(isBusinessTelephoneHref('tel:00989126769048')).toBe(true)
    expect(isBusinessTelephoneHref('tel:989126769048')).toBe(true)
    expect(isBusinessTelephoneHref('tel:+98 912 676 9048')).toBe(true)
    expect(isBusinessTelephoneHref('tel:0912-676-9048')).toBe(true)
    expect(isBusinessTelephoneHref('tel:(0912)6769048')).toBe(true)
    expect(isBusinessTelephoneHref('tel:۰۹۱۲۶۷۶۹۰۴۸')).toBe(true)
    expect(isBusinessTelephoneHref('tel:٠٩١٢٦٧٦٩٠٤٨')).toBe(true)
  })

  it('rejects unrelated and malformed telephone destinations', () => {
    expect(isBusinessTelephoneHref('tel:09121234567')).toBe(false)
    expect(isBusinessTelephoneHref('tel:117')).toBe(false)
    expect(isBusinessTelephoneHref('tel:02120117')).toBe(false)
    expect(isBusinessTelephoneHref('tel:')).toBe(false)
    expect(isBusinessTelephoneHref('tel:abc')).toBe(false)
    expect(isBusinessTelephoneHref('tel:+989126769048x')).toBe(false)
    expect(isBusinessTelephoneHref('tel:+989126769048?call=1')).toBe(false)
    expect(matchContactHref('tel:02120117')).toBeNull()
  })

  it('recognizes the genuine business WhatsApp link', () => {
    expect(isBusinessWhatsAppHref('https://wa.me/989126769048')).toBe(true)
    expect(matchContactHref('https://wa.me/989126769048')).toBe('whatsapp')
  })

  it('accepts a business WhatsApp link with a message-prefill parameter (never transmitted)', () => {
    expect(isBusinessWhatsAppHref('https://wa.me/989126769048?text=hello')).toBe(true)
  })

  it('rejects unrelated WhatsApp numbers, lookalike hosts and non-HTTPS schemes', () => {
    expect(isBusinessWhatsAppHref('https://wa.me/989126769049')).toBe(false)
    expect(isBusinessWhatsAppHref('https://wa.me.evil.com/989126769048')).toBe(false)
    expect(isBusinessWhatsAppHref('https://wa.me@evil.com/989126769048')).toBe(false)
    expect(isBusinessWhatsAppHref('http://wa.me/989126769048')).toBe(false)
    expect(isBusinessWhatsAppHref('https://api.whatsapp.com/send?phone=989126769048')).toBe(false)
    expect(isBusinessWhatsAppHref('https://wa.me/989126769048evil')).toBe(false)
  })

  it('rejects WhatsApp URLs carrying embedded credentials or a non-default port', () => {
    expect(isBusinessWhatsAppHref('https://user:pass@wa.me/989126769048')).toBe(false)
    expect(isBusinessWhatsAppHref('https://evil.com@wa.me/989126769048')).toBe(false)
    expect(isBusinessWhatsAppHref('https://wa.me:8443/989126769048')).toBe(false)
  })

  it('rejects ordinary HTTP links and internal article links', () => {
    expect(matchContactHref('https://www.memareh.com/articles/example')).toBeNull()
    expect(matchContactHref('/articles/example')).toBeNull()
    expect(matchContactHref('#section')).toBeNull()
    expect(matchContactHref('')).toBeNull()
  })
})

describe('bounded route classification', () => {
  it('classifies public page types', () => {
    expect(classifyPageType('/')).toBe('home')
    expect(classifyPageType('/articles')).toBe('listing')
    expect(classifyPageType('/contact-us')).toBe('contact')
    expect(classifyPageType('/articles/example-slug')).toBe('article')
    expect(classifyPageType('/anything-else')).toBe('other')
  })

  it('extracts a safe article slug only when applicable', () => {
    expect(extractArticleSlug('/articles/example-slug')).toBe('example-slug')
    expect(extractArticleSlug('/articles/example-slug?q=1#top')).toBe('example-slug')
    expect(extractArticleSlug('/')).toBeUndefined()
    expect(extractArticleSlug('/articles/a/b')).toBeUndefined()
  })

  it('excludes non-public / auth / admin surfaces', () => {
    expect(isPublicContactPath('/')).toBe(true)
    expect(isPublicContactPath('/articles/slug')).toBe(true)
    expect(isPublicContactPath('/contact-us')).toBe(true)
    expect(isPublicContactPath('/admin')).toBe(false)
    expect(isPublicContactPath('/admin/articles')).toBe(false)
    expect(isPublicContactPath('/login')).toBe(false)
    expect(isPublicContactPath('/register')).toBe(false)
    expect(isPublicContactPath('/profile')).toBe(false)
    expect(isPublicContactPath('/api/revalidate')).toBe(false)
    expect(isPublicContactPath('/auth/callback')).toBe(false)
  })
})

describe('trackContactInteraction', () => {
  it('dispatches a valid telephone event payload', () => {
    stubGtag()
    trackContactInteraction({ ...phoneInput, articleSlug: 'example-slug' })
    expect(gtag).toHaveBeenCalledTimes(1)
    expect(gtag).toHaveBeenCalledWith('event', 'phone_click', {
      contact_channel: 'phone',
      contact_location: 'article_body',
      page_type: 'article',
      article_slug: 'example-slug',
    })
  })

  it('dispatches a valid WhatsApp event payload', () => {
    stubGtag()
    trackContactInteraction({
      channel: 'whatsapp',
      location: 'article_sticky_cta',
      pageType: 'article',
    })
    expect(gtag).toHaveBeenCalledTimes(1)
    expect(gtag).toHaveBeenCalledWith('event', 'whatsapp_click', {
      contact_channel: 'whatsapp',
      contact_location: 'article_sticky_cta',
      page_type: 'article',
    })
  })

  it('is a no-op without window (SSR)', () => {
    expect(() => trackContactInteraction(phoneInput)).not.toThrow()
    expect(gtag).not.toHaveBeenCalled()
  })

  it('is a no-op without gtag', () => {
    ;(globalThis as any).window = {}
    expect(() => trackContactInteraction(phoneInput)).not.toThrow()
  })

  it('is a no-op when analytics is disabled (development)', () => {
    stubGtag()
    vi.stubEnv('NODE_ENV', 'development')
    trackContactInteraction(phoneInput)
    expect(gtag).not.toHaveBeenCalled()
  })

  it('never surfaces an analytics exception', () => {
    stubGtag(() => {
      throw new Error('blocked by ad blocker')
    })
    expect(() => trackContactInteraction(phoneInput)).not.toThrow()
  })

  it('emits no sensitive payload fields', () => {
    stubGtag()
    trackContactInteraction({ ...phoneInput, articleSlug: '../../admin?token=secret' })
    const params = gtag.mock.calls[0][2]
    expect(Object.keys(params).sort()).toEqual(['contact_channel', 'contact_location', 'page_type'])
  })

  it('falls back to other for out-of-bounds parameter values', () => {
    stubGtag()
    trackContactInteraction({
      channel: 'phone',
      location: 'some_css_text' as never,
      pageType: 'arbitrary' as never,
    })
    expect(gtag.mock.calls[0][2]).toMatchObject({ contact_location: 'other', page_type: 'other' })
  })

  it('includes article_slug only when applicable', () => {
    stubGtag()
    trackContactInteraction({ channel: 'phone', location: 'home_section', pageType: 'home' })
    expect(gtag.mock.calls[0][2].article_slug).toBeUndefined()
  })

  it('suppresses the event when the analytics boundary disables collection', () => {
    stubGtag()
    trackContactInteraction(phoneInput, { enabled: false })
    expect(gtag).not.toHaveBeenCalled()
  })

  it('still emits when the boundary explicitly enables collection', () => {
    stubGtag()
    trackContactInteraction(phoneInput, { enabled: true })
    expect(gtag).toHaveBeenCalledTimes(1)
  })
})
