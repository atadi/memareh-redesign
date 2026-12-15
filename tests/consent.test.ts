import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  CONSENT_CHANGE_EVENT,
  CONSENT_STORAGE_KEY,
  clearConsentPreference,
  isConsentPreference,
  notifyConsentChange,
  readConsentPreference,
  writeConsentPreference,
} from '@/lib/consent'
import {
  ANALYTICS_ENABLED_FLAG,
  APPROVED_ANALYTICS_HOST,
  APPROVED_SITE_URL,
  CONSENT_MODE_DEFAULT,
  CONSENT_MODE_DENIED,
  CONSENT_MODE_GRANTED,
  GA4_DISABLE_PROPERTY,
  analyticsBoundaryAllowsContactEvents,
  explicitPageLocation,
  isApprovedAnalyticsDeployment,
  isPublicAnalyticsPath,
  resolveAnalyticsState,
  sanitizeVercelEvent,
  shouldSendVercelEvent,
} from '@/lib/analytics-boundary'

function fakeStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial))
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
    data,
  }
}

const eligible = {
  preference: 'granted' as const,
  pathname: '/articles/example-slug',
  hostname: APPROVED_ANALYTICS_HOST,
  deployment: 'production' as const,
}

describe('minimal first-party consent preference', () => {
  it('treats no stored preference as no consent', () => {
    const store = fakeStorage()
    expect(readConsentPreference(store)).toBeNull()
    expect(resolveAnalyticsState({ ...eligible, preference: null }).reason).toBe('no-consent')
    expect(resolveAnalyticsState({ ...eligible, preference: null }).allowed).toBe(false)
  })

  it('persists explicit acceptance and reads it back', () => {
    const store = fakeStorage()
    expect(writeConsentPreference('granted', store)).toBe(true)
    expect(store.data.get(CONSENT_STORAGE_KEY)).toBe('granted')
    expect(readConsentPreference(store)).toBe('granted')
    expect(resolveAnalyticsState(eligible)).toEqual({ allowed: true, reason: 'allowed' })
  })

  it('persists explicit rejection and keeps analytics disabled', () => {
    const store = fakeStorage()
    expect(writeConsentPreference('denied', store)).toBe(true)
    expect(readConsentPreference(store)).toBe('denied')
    expect(resolveAnalyticsState({ ...eligible, preference: 'denied' })).toEqual({
      allowed: false,
      reason: 'rejected',
    })
  })

  it('supports consent withdrawal by clearing the preference', () => {
    const store = fakeStorage({ [CONSENT_STORAGE_KEY]: 'granted' })
    expect(clearConsentPreference(store)).toBe(true)
    expect(readConsentPreference(store)).toBeNull()
    expect(resolveAnalyticsState({ ...eligible, preference: readConsentPreference(store) }).reason).toBe(
      'no-consent',
    )
  })

  it('ignores malformed stored values and only accepts the two valid values', () => {
    expect(isConsentPreference('maybe')).toBe(false)
    expect(isConsentPreference(undefined)).toBe(false)
    expect(readConsentPreference(fakeStorage({ [CONSENT_STORAGE_KEY]: 'accepted' }))).toBeNull()
  })

  it('degrades gracefully when localStorage throws', () => {
    const failing = {
      getItem: () => { throw new Error('SecurityError') },
      setItem: () => { throw new Error('QuotaExceededError') },
      removeItem: () => { throw new Error('SecurityError') },
    }
    expect(readConsentPreference(failing)).toBeNull()
    expect(writeConsentPreference('granted', failing)).toBe(false)
    expect(clearConsentPreference(failing)).toBe(false)
    expect(resolveAnalyticsState({ ...eligible, preference: readConsentPreference(failing) }).allowed).toBe(false)
  })

  it('exposes a consent-change event name without creating identifiers', () => {
    expect(CONSENT_CHANGE_EVENT).toBe('memareh:consent-change')
    expect(CONSENT_STORAGE_KEY).not.toContain('user')
    expect(() => notifyConsentChange('granted')).not.toThrow()
  })
})

describe('production vs non-production environment boundary', () => {
  it('recognizes only VERCEL_ENV=production with the owner-verified canonical site URL', () => {
    expect(isApprovedAnalyticsDeployment('production', APPROVED_SITE_URL)).toBe('production')
    expect(isApprovedAnalyticsDeployment('preview', APPROVED_SITE_URL)).toBe('non-production')
    expect(isApprovedAnalyticsDeployment(undefined, APPROVED_SITE_URL)).toBe('non-production')
    expect(isApprovedAnalyticsDeployment('production', 'https://preview.example.vercel.app')).toBe(
      'non-production',
    )
  })

  it('suppresses local dev, tests, preview and other hostnames', () => {
    expect(resolveAnalyticsState({ ...eligible, deployment: 'non-production' }).reason).toBe(
      'non-production-environment',
    )
    expect(resolveAnalyticsState({ ...eligible, hostname: 'localhost' }).reason).toBe(
      'unapproved-hostname',
    )
    expect(
      resolveAnalyticsState({ ...eligible, hostname: 'memareh-redesign.vercel.app' }).reason,
    ).toBe('unapproved-hostname')
  })
})

describe('native GA4 route boundary', () => {
  it('shares the contact tracker public-route definition', () => {
    expect(isPublicAnalyticsPath('/')).toBe(true)
    expect(isPublicAnalyticsPath('/articles/example?token=secret')).toBe(true)
    expect(isPublicAnalyticsPath('/contact-us')).toBe(true)
    for (const path of ['/admin', '/admin/login', '/login', '/register', '/profile', '/api/revalidate', '/auth/callback']) {
      expect(isPublicAnalyticsPath(path)).toBe(false)
      expect(resolveAnalyticsState({ ...eligible, pathname: path }).reason).toBe('private-route')
    }
  })
})

describe('Basic Consent Mode v2 settings', () => {
  it('always denies advertising-related consent', () => {
    for (const settings of [CONSENT_MODE_DEFAULT, CONSENT_MODE_GRANTED, CONSENT_MODE_DENIED]) {
      expect(settings.ad_storage).toBe('denied')
      expect(settings.ad_user_data).toBe('denied')
      expect(settings.ad_personalization).toBe('denied')
    }
    expect(CONSENT_MODE_DEFAULT.analytics_storage).toBe('denied')
    expect(CONSENT_MODE_GRANTED.analytics_storage).toBe('granted')
    expect(CONSENT_MODE_DENIED.analytics_storage).toBe('denied')
  })

  it('exposes the documented GA4 disabling property name', () => {
    expect(GA4_DISABLE_PROPERTY).toBe('ga-disable-G-EVR583NXGN')
  })
})

describe('contact-event and Vercel Analytics suppression helpers', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('allows contact events only with the live boundary flag and granted consent', () => {
    const store = fakeStorage({ [CONSENT_STORAGE_KEY]: 'granted' })
    vi.stubGlobal('window', { localStorage: store, [ANALYTICS_ENABLED_FLAG]: true })
    const w = window as unknown as Window
    expect(analyticsBoundaryAllowsContactEvents(w)).toBe(true)
    ;(w as unknown as Record<string, unknown>)[GA4_DISABLE_PROPERTY] = true
    expect(analyticsBoundaryAllowsContactEvents(w)).toBe(false)
    ;(w as unknown as Record<string, unknown>)[GA4_DISABLE_PROPERTY] = false
    ;(w as unknown as Record<string, unknown>)[ANALYTICS_ENABLED_FLAG] = false
    expect(analyticsBoundaryAllowsContactEvents(w)).toBe(false)
    expect(analyticsBoundaryAllowsContactEvents(undefined)).toBe(false)
  })

  it('Vercel beforeSend fails closed and keeps only approved public URLs', () => {
    expect(shouldSendVercelEvent({ url: 'https://www.memareh.com/articles/slug' }, true)).toBe(true)
    expect(shouldSendVercelEvent({ url: 'https://www.memareh.com/admin/users' }, true)).toBe(false)
    expect(shouldSendVercelEvent({ url: 'https://preview.vercel.app/' }, true)).toBe(false)
    expect(shouldSendVercelEvent({ url: 'https://www.memareh.com/' }, false)).toBe(false)
    expect(shouldSendVercelEvent({ url: 'not a url' }, true)).toBe(false)
    expect(
      sanitizeVercelEvent(
        { url: 'https://www.memareh.com/articles/x?token=secret&utm_source=google' },
        true,
      ),
    ).toEqual({ url: 'https://www.memareh.com/articles/x?utm_source=google' })
    expect(sanitizeVercelEvent({ url: 'https://www.memareh.com/admin' }, true)).toBeNull()
    expect(sanitizeVercelEvent({ url: 'https://www.memareh.com/' }, false)).toBeNull()
  })
})

describe('explicit page-view URL construction', () => {
  it('uses the canonical origin and strips query strings and fragments', () => {
    expect(explicitPageLocation('/articles/example?q=secret#top')).toBe(
      'https://www.memareh.com/articles/example',
    )
    expect(explicitPageLocation('/')).toBe('https://www.memareh.com/')
  })

  it('preserves allowlisted campaign attribution without exposing sensitive parameters', () => {
    expect(explicitPageLocation('/', '?utm_source=google&token=secret&next=/admin')).toBe(
      'https://www.memareh.com/?utm_source=google',
    )
    expect(explicitPageLocation('/', '?email=a%40b.com&text=hello&utm_medium=organic')).toBe(
      'https://www.memareh.com/?utm_medium=organic',
    )
    expect(explicitPageLocation('/articles/x', '?code=secret&utm_campaign=winter')).toBe(
      'https://www.memareh.com/articles/x?utm_campaign=winter',
    )
    expect(explicitPageLocation('/', '?utm_source=%3Cscript%3E')).toBe(
      'https://www.memareh.com/',
    )
  })
})
