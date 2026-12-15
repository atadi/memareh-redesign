// @vitest-environment jsdom
import { StrictMode, act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const env = vi.hoisted(() => ({
  pathname: '/' as string,
  scripts: [] as { src?: string; id?: string; children?: string }[],
  beforeSend: null as null | ((event: { url: string }) => unknown),
  analyticsRenders: 0,
}))

vi.mock('next/navigation', () => ({ usePathname: () => env.pathname }))
vi.mock('next/script', () => ({
  default: (props: { src?: string; id?: string; children?: string }) => {
    if (!env.scripts.some((s) => s.id === props.id && s.src === props.src)) {
      env.scripts.push({ src: props.src, id: props.id, children: props.children })
    }
    return null
  },
}))
vi.mock('@vercel/analytics/next', () => ({
  Analytics: ({ beforeSend }: { beforeSend: (event: { url: string }) => unknown }) => {
    env.beforeSend = beforeSend
    env.analyticsRenders += 1
    return null
  },
}))

import { AnalyticsBoundary } from '@/components/AnalyticsBoundary'
import {
  ANALYTICS_ENABLED_FLAG,
  GA4_DISABLE_PROPERTY,
} from '@/lib/analytics-boundary'
import {
  CONSENT_CHANGE_EVENT,
  CONSENT_STORAGE_KEY,
  clearConsentPreference,
  notifyConsentChange,
  readConsentPreference,
  writeConsentPreference,
} from '@/lib/consent'

const gtag = vi.fn()
let container: HTMLDivElement
let root: Root
const HOST = 'www.memareh.com'

function flags(): Record<string, unknown> {
  return window as unknown as Record<string, unknown>
}

function mount(deployment: 'production' | 'non-production' = 'production', strict = false) {
  const boundary = <AnalyticsBoundary deployment={deployment} hostname={HOST} />
  act(() => root.render(strict ? <StrictMode>{boundary}</StrictMode> : boundary))
}

function navigate(path: string) {
  env.pathname = path
  act(() => root.render(<AnalyticsBoundary deployment="production" hostname={HOST} />))
}

function pageViews() {
  return gtag.mock.calls.filter((c) => c[0] === 'event' && c[1] === 'page_view')
}

function consentCalls() {
  return gtag.mock.calls.filter((c) => c[0] === 'consent')
}

beforeEach(() => {
  ;(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true
  env.pathname = '/'
  env.scripts = []
  env.beforeSend = null
  env.analyticsRenders = 0
  gtag.mockReset()
  ;(window as any).gtag = gtag
  ;(window as any).dataLayer = []
  localStorage.clear()
  flags()[GA4_DISABLE_PROPERTY] = true
  delete flags()[ANALYTICS_ENABLED_FLAG]
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => root.unmount())
  document.body.innerHTML = ''
  delete (window as any).gtag
  delete (window as any).dataLayer
  delete flags()[GA4_DISABLE_PROPERTY]
  delete flags()[ANALYTICS_ENABLED_FLAG]
  vi.restoreAllMocks()
})

describe('AnalyticsBoundary — Basic Consent Mode', () => {
  it('loads nothing on an initial public visit without consent', () => {
    mount()
    expect(env.scripts).toHaveLength(0)
    expect(env.analyticsRenders).toBe(0)
    expect(pageViews()).toHaveLength(0)
    expect(flags()[GA4_DISABLE_PROPERTY]).toBe(true)
    expect(flags()[ANALYTICS_ENABLED_FLAG]).toBe(false)
  })

  it('loads nothing on an initial private-route visit even with a stored grant', () => {
    writeConsentPreference('granted')
    env.pathname = '/admin/login'
    mount()
    expect(env.scripts).toHaveLength(0)
    expect(pageViews()).toHaveLength(0)
    expect(flags()[GA4_DISABLE_PROPERTY]).toBe(true)
  })

  it('initializes exactly once on an eligible public route with consent', () => {
    writeConsentPreference('granted')
    mount()
    expect(env.scripts.filter((s) => s.src?.includes('gtag/js'))).toHaveLength(1)
    expect(env.scripts.filter((s) => s.id === 'google-analytics')).toHaveLength(1)
    expect(env.scripts.find((s) => s.id === 'google-analytics')?.children).toContain(
      'send_page_view: false',
    )
    expect(env.analyticsRenders).toBe(1)
    expect(flags()[GA4_DISABLE_PROPERTY]).toBe(false)
    expect(flags()[ANALYTICS_ENABLED_FLAG]).toBe(true)
    expect(pageViews()).toHaveLength(1)
    expect(pageViews()[0][2]).toEqual({ page_location: 'https://www.memareh.com/' })
  })

  it('emits no duplicate page views on repeated renders or StrictMode', () => {
    writeConsentPreference('granted')
    mount('production', true)
    mount('production', true)
    mount('production', true)
    expect(pageViews()).toHaveLength(1)
  })

  it('sets Consent Mode defaults before config and always denies advertising consent', () => {
    writeConsentPreference('granted')
    mount()
    expect(consentCalls()[0]).toEqual(['consent', 'default', {
      ad_storage: 'denied',
      ad_user_data: 'denied',
      ad_personalization: 'denied',
      analytics_storage: 'denied',
    }])
    for (const call of consentCalls()) {
      expect(call[2].ad_storage).toBe('denied')
      expect(call[2].ad_user_data).toBe('denied')
      expect(call[2].ad_personalization).toBe('denied')
    }
    expect(consentCalls().some((c) => c[1] === 'update' && c[2].analytics_storage === 'granted')).toBe(true)
  })

  it('suppresses collection on public-to-private navigation', () => {
    writeConsentPreference('granted')
    mount()
    expect(pageViews()).toHaveLength(1)
    navigate('/admin/users')
    expect(flags()[GA4_DISABLE_PROPERTY]).toBe(true)
    expect(flags()[ANALYTICS_ENABLED_FLAG]).toBe(false)
    expect(pageViews()).toHaveLength(1)
    expect(consentCalls().at(-1)?.[2].analytics_storage).toBe('denied')
    expect(env.beforeSend?.({ url: 'https://www.memareh.com/admin/users' })).toBeNull()
  })

  it('restores collection on private-to-public navigation with valid consent', () => {
    writeConsentPreference('granted')
    env.pathname = '/admin'
    mount()
    expect(env.scripts).toHaveLength(0)
    navigate('/articles/example-slug')
    expect(env.scripts.filter((s) => s.src?.includes('gtag/js'))).toHaveLength(1)
    expect(flags()[ANALYTICS_ENABLED_FLAG]).toBe(true)
    expect(pageViews()).toHaveLength(1)
    expect(pageViews()[0][2]).toEqual({
      page_location: 'https://www.memareh.com/articles/example-slug',
    })
  })

  it('suppresses future events after consent withdrawal and never reinitializes', () => {
    writeConsentPreference('granted')
    mount()
    const scriptsBefore = env.scripts.length
    act(() => {
      clearConsentPreference()
      notifyConsentChange(null)
    })
    expect(flags()[GA4_DISABLE_PROPERTY]).toBe(true)
    expect(flags()[ANALYTICS_ENABLED_FLAG]).toBe(false)
    expect(consentCalls().at(-1)?.[2].analytics_storage).toBe('denied')
    expect(env.beforeSend?.({ url: 'https://www.memareh.com/' })).toBeNull()
    // already-loaded scripts are not removed on unmount; no second init
    expect(env.scripts).toHaveLength(scriptsBefore)
    act(() => {
      writeConsentPreference('granted')
      notifyConsentChange('granted')
    })
    expect(env.scripts.filter((s) => s.src?.includes('gtag/js'))).toHaveLength(1)
    expect(pageViews()).toHaveLength(2)
  })

  it('suppresses everything in non-production deployments', () => {
    writeConsentPreference('granted')
    mount('non-production')
    expect(env.scripts).toHaveLength(0)
    expect(env.analyticsRenders).toBe(0)
    expect(pageViews()).toHaveLength(0)
    expect(flags()[GA4_DISABLE_PROPERTY]).toBe(true)
  })

  it('fails closed for a custom storage event and an unapproved hostname', () => {
    writeConsentPreference('granted')
    act(() => root.render(<AnalyticsBoundary deployment="production" hostname="preview.vercel.app" />))
    expect(env.scripts).toHaveLength(0)
    expect(flags()[ANALYTICS_ENABLED_FLAG]).toBe(false)
  })

  it('Vercel Analytics beforeSend only forwards approved public events while allowed', () => {
    writeConsentPreference('granted')
    mount()
    expect(env.beforeSend).toBeTypeOf('function')
    expect(env.beforeSend?.({ url: 'https://www.memareh.com/contact-us?token=secret' })).toEqual({
      url: 'https://www.memareh.com/contact-us',
    })
    expect(env.beforeSend?.({ url: 'https://www.memareh.com/login' })).toBeNull()
    expect(env.beforeSend?.({ url: 'https://preview.vercel.app/' })).toBeNull()
  })

  it('re-reads consent from the custom consent event', () => {
    mount()
    act(() => {
      writeConsentPreference('granted')
      window.dispatchEvent(new Event(CONSENT_CHANGE_EVENT))
    })
    expect(localStorage.getItem(CONSENT_STORAGE_KEY)).toBe('granted')
    expect(flags()[ANALYTICS_ENABLED_FLAG]).toBe(true)
    expect(pageViews()).toHaveLength(1)
  })

  it('does not initialize analytics from an in-memory choice when localStorage is unavailable', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('SecurityError')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('SecurityError')
    })
    mount()
    act(() => {
      writeConsentPreference('granted')
      notifyConsentChange('granted')
    })
    expect(readConsentPreference()).toBeNull()
    expect(env.scripts).toHaveLength(0)
    expect(pageViews()).toHaveLength(0)
    expect(flags()[ANALYTICS_ENABLED_FLAG]).toBe(false)
    expect(flags()[GA4_DISABLE_PROPERTY]).toBe(true)
  })

  it('rejection never initializes analytics', () => {
    writeConsentPreference('denied')
    mount()
    expect(env.scripts).toHaveLength(0)
    expect(pageViews()).toHaveLength(0)
    expect(flags()[ANALYTICS_ENABLED_FLAG]).toBe(false)
  })
})
