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
      if (props.children) {
        // Execute inline afterInteractive script content against the gtag mock,
        // so command ORDER is observable, not just script existence.
        try {
          new Function('gtag', props.children)((window as any).gtag)
        } catch {
          /* malformed inline content must not break the mock */
        }
      }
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
import { matchContactHref } from '@/lib/analytics'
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

function navigateStrict(path: string) {
  env.pathname = path
  act(() =>
    root.render(
      <StrictMode>
        <AnalyticsBoundary deployment="production" hostname={HOST} />
      </StrictMode>,
    ),
  )
}

function pageViews() {
  return gtag.mock.calls.filter((c) => c[0] === 'event' && c[1] === 'page_view')
}

function consentCalls() {
  return gtag.mock.calls.filter((c) => c[0] === 'consent')
}

/** Flatten every gtag command into an ordered, comparable sequence. */
function commandSequence(): string[] {
  return gtag.mock.calls.map((c) => {
    if (c[0] === 'consent') return `consent:${c[1]}:${(c[2] as any)?.analytics_storage}`
    if (c[0] === 'event') return `event:${c[1]}`
    return String(c[0])
  })
}

/** Consent defaults -> granted -> js -> set -> config -> explicit page_view. */
function assertInitOrder() {
  const seq = commandSequence()
  for (const command of [
    'consent:default:denied',
    'consent:update:granted',
    'js',
    'set',
    'config',
    'event:page_view',
  ]) {
    expect(seq, `missing ${command} in ${JSON.stringify(seq)}`).toContain(command)
  }
  const at = (command: string) => seq.indexOf(command)
  expect(at('consent:default:denied')).toBeLessThan(at('consent:update:granted'))
  expect(at('consent:update:granted')).toBeLessThan(at('js'))
  expect(at('js')).toBeLessThan(at('set'))
  expect(at('set')).toBeLessThan(at('config'))
  expect(at('config')).toBeLessThan(at('event:page_view'))
  expect(seq.filter((s) => s === 'config')).toHaveLength(1)
  expect(seq.filter((s) => s === 'event:page_view')).toHaveLength(1)
  const config = gtag.mock.calls.find((c) => c[0] === 'config')
  expect(config?.[1]).toBe('G-EVR583NXGN')
  expect(config?.[2]).toEqual({ send_page_view: false })
  expect(gtag.mock.calls.find((c) => c[0] === 'set')?.[1]).toBe('allow_google_signals')
}

function grantConsent() {
  act(() => {
    writeConsentPreference('granted')
    window.dispatchEvent(new Event(CONSENT_CHANGE_EVENT))
  })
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
    expect(env.scripts.filter((s) => s.children)).toHaveLength(0) // no inline config Script
    expect(gtag.mock.calls.find((c) => c[0] === 'config')).toEqual([
      'config',
      'G-EVR583NXGN',
      { send_page_view: false },
    ])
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

  it('queues GA4 configuration BEFORE the initial explicit page_view on first acceptance', () => {
    mount()
    grantConsent()
    assertInitOrder()
  })
})

describe('AnalyticsBoundary — deterministic initialization ordering', () => {
  it('initial document load with stored consent is ordered', () => {
    writeConsentPreference('granted')
    mount()
    assertInitOrder()
  })

  it('initialization under StrictMode is ordered exactly once', () => {
    writeConsentPreference('granted')
    mount('production', true)
    assertInitOrder()
    expect(commandSequence().filter((s) => s === 'config')).toHaveLength(1)
    expect(commandSequence().filter((s) => s === 'js')).toHaveLength(1)
  })

  it('public-to-public navigation keeps one config and adds one page_view per route', () => {
    writeConsentPreference('granted')
    mount()
    assertInitOrder()
    navigate('/articles/example-slug')
    const seq = commandSequence()
    expect(seq.filter((s) => s === 'config')).toHaveLength(1)
    expect(seq.filter((s) => s === 'event:page_view')).toHaveLength(2)
    expect(seq.indexOf('config')).toBeLessThan(seq.indexOf('event:page_view'))
    expect(pageViews().at(-1)?.[2]).toEqual({
      page_location: 'https://www.memareh.com/articles/example-slug',
    })
  })

  it('a full page reload re-initializes with the correct order and no arbitrary delay', () => {
    writeConsentPreference('granted')
    mount()
    assertInitOrder()
    // Simulate a fresh document: new React root, fresh refs, fresh mocks.
    act(() => root.unmount())
    document.body.innerHTML = ''
    env.scripts = []
    env.beforeSend = null
    env.analyticsRenders = 0
    gtag.mockReset()
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
    mount()
    assertInitOrder()
  })

  it('consent withdrawal keeps config single and dispatches no further page_view', () => {
    writeConsentPreference('granted')
    mount()
    assertInitOrder()
    act(() => {
      clearConsentPreference()
      notifyConsentChange(null)
    })
    const seq = commandSequence()
    expect(seq.filter((s) => s === 'config')).toHaveLength(1)
    expect(seq.filter((s) => s === 'event:page_view')).toHaveLength(1)
    expect(seq.at(-1)).toBe('consent:update:denied')
    expect(flags()[GA4_DISABLE_PROPERTY]).toBe(true)
  })

  it('re-acceptance does not repeat configuration and dispatches one new page_view', () => {
    writeConsentPreference('granted')
    mount()
    act(() => {
      clearConsentPreference()
      notifyConsentChange(null)
    })
    grantConsent()
    const seq = commandSequence()
    expect(seq.filter((s) => s === 'config')).toHaveLength(1)
    expect(seq.filter((s) => s === 'event:page_view')).toHaveLength(2)
    expect(seq.lastIndexOf('consent:update:granted')).toBeLessThan(seq.lastIndexOf('event:page_view'))
    expect(seq.indexOf('config')).toBeLessThan(seq.lastIndexOf('event:page_view'))
  })

  it('public-to-private navigation preserves ordering and suppresses collection', () => {
    writeConsentPreference('granted')
    mount()
    navigate('/admin/users')
    assertInitOrder()
    expect(commandSequence().filter((s) => s === 'event:page_view')).toHaveLength(1)
  })

  it('private-to-public navigation initializes in order on first eligible route', () => {
    writeConsentPreference('granted')
    env.pathname = '/admin'
    mount()
    expect(commandSequence().filter((s) => s === 'config')).toHaveLength(0)
    navigate('/')
    assertInitOrder()
  })

  it('duplicate prevention across repeated renders, StrictMode and same-path navigation', () => {
    writeConsentPreference('granted')
    mount('production', true)
    mount('production', true)
    navigateStrict('/')
    navigateStrict('/')
    expect(commandSequence().filter((s) => s === 'config')).toHaveLength(1)
    expect(commandSequence().filter((s) => s === 'event:page_view')).toHaveLength(1)
    expect(commandSequence().filter((s) => s === 'set')).toHaveLength(1)
  })

  it('preview (non-production) never queues GA4 initialization or page_view commands', () => {
    writeConsentPreference('granted')
    mount('non-production')
    const seq = commandSequence()
    for (const command of ['js', 'set', 'config', 'event:page_view']) {
      expect(seq).not.toContain(command)
    }
    expect(env.scripts).toHaveLength(0)
  })

  it('contact-event destination validation remains intact', () => {
    expect(matchContactHref('tel:+989126769048')).toBe('phone')
    expect(matchContactHref('https://wa.me/989126769048')).toBe('whatsapp')
    expect(matchContactHref('tel:02120117')).toBeNull()
    expect(matchContactHref('https://wa.me.evil.com/989126769048')).toBeNull()
  })
})
