// @vitest-environment jsdom
import { StrictMode, act, type ReactElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ContactInteractionTracker } from '@/components/ContactInteractionTracker'
import { ANALYTICS_ENABLED_FLAG, GA4_DISABLE_PROPERTY } from '@/lib/analytics-boundary'
import { clearConsentPreference, writeConsentPreference } from '@/lib/consent'

const gtag = vi.fn()
let container: HTMLDivElement
let root: Root

beforeEach(() => {
  ;(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true
  ;(window as any).gtag = gtag
  gtag.mockReset()
  window.history.pushState({}, '', '/')
  // Approved production boundary: explicit consent stored, no disabling flag.
  writeConsentPreference('granted')
  ;(window as any)[ANALYTICS_ENABLED_FLAG] = true
  ;(window as any)[GA4_DISABLE_PROPERTY] = false
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => root.unmount())
  document.body.innerHTML = ''
  delete (window as any).gtag
  clearConsentPreference()
  delete (window as any)[ANALYTICS_ENABLED_FLAG]
  delete (window as any)[GA4_DISABLE_PROPERTY]
})

function mount(ui: ReactElement = <ContactInteractionTracker analyticsDeployment="production" />) {
  act(() => root.render(ui))
}

function insert(html: string, parent: Element = document.body): Element {
  parent.insertAdjacentHTML('beforeend', html)
  return parent.lastElementChild!
}

function click(el: Element): MouseEvent {
  const event = new window.MouseEvent('click', { bubbles: true, cancelable: true })
  act(() => el.dispatchEvent(event))
  return event
}

function lastPayload(): Record<string, string> {
  return gtag.mock.calls.at(-1)![2]
}

function lastEventName(): string {
  return gtag.mock.calls.at(-1)![1]
}

describe('ContactInteractionTracker', () => {
  it('tracks a shared telephone CTA (article sticky CTA in header)', () => {
    window.history.pushState({}, '', '/articles/example-slug')
    const header = insert('<header><a href="tel:+989126769048"><span>تماس فوری</span></a></header>')
    mount()
    click(header.querySelector('a')!)
    expect(gtag).toHaveBeenCalledTimes(1)
    expect(lastEventName()).toBe('phone_click')
    expect(lastPayload()).toEqual({
      contact_channel: 'phone',
      contact_location: 'article_sticky_cta',
      page_type: 'article',
      article_slug: 'example-slug',
    })
  })

  it('tracks a shared WhatsApp CTA', () => {
    window.history.pushState({}, '', '/articles/example-slug')
    const header = insert('<header><a href="https://wa.me/989126769048">واتساپ</a></header>')
    mount()
    click(header.querySelector('a')!)
    expect(lastEventName()).toBe('whatsapp_click')
    expect(lastPayload().contact_channel).toBe('whatsapp')
    expect(lastPayload().contact_location).toBe('article_sticky_cta')
  })

  it('tracks a telephone anchor inside database-backed article HTML', () => {
    window.history.pushState({}, '', '/articles/example-slug')
    const body = insert('<div class="article-content"><a href="tel:09126769048">📞 تماس فوری</a></div>')
    mount()
    click(body.querySelector('a')!)
    expect(lastEventName()).toBe('phone_click')
    expect(lastPayload().contact_location).toBe('article_body')
  })

  it('tracks a WhatsApp anchor inside database-backed article HTML', () => {
    window.history.pushState({}, '', '/articles/example-slug')
    const body = insert('<div class="article-content"><a href="https://wa.me/989126769048">💬 واتساپ</a></div>')
    mount()
    click(body.querySelector('a')!)
    expect(lastEventName()).toBe('whatsapp_click')
    expect(lastPayload().contact_location).toBe('article_body')
  })

  it('resolves the nearest anchor from nested text, icons and SVG', () => {
    window.history.pushState({}, '', '/contact-us')
    const card = insert('<a href="tel:+989126769048"><svg><path /></svg><span>تماس</span></a>')
    mount()
    click(card.querySelector('svg')!)
    expect(gtag).toHaveBeenCalledTimes(1)
    expect(lastEventName()).toBe('phone_click')
    expect(lastPayload().contact_location).toBe('contact_page')
  })

  it('supports dynamically inserted article content', () => {
    window.history.pushState({}, '', '/articles/example-slug')
    mount()
    const dynamic = insert('<div class="article-content"><a href="tel:۰۹۱۲۶۷۶۹۰۴۸">تماس</a></div>')
    click(dynamic.querySelector('a')!)
    expect(lastEventName()).toBe('phone_click')
  })

  it('classifies the emergency banner and home / contact / other locations', () => {
    mount()
    const banner = insert('<div class="bg-red-600"><a href="tel:09126769048">تماس</a></div>')
    click(banner.querySelector('a')!)
    expect(lastPayload().contact_location).toBe('emergency_banner')
    banner.remove()

    window.history.pushState({}, '', '/')
    const home = insert('<div><a href="tel:09126769048">تماس</a></div>')
    click(home.querySelector('a')!)
    expect(lastPayload().contact_location).toBe('home_section')
    home.remove()

    window.history.pushState({}, '', '/articles')
    const listing = insert('<div><a href="tel:09126769048">تماس</a></div>')
    click(listing.querySelector('a')!)
    expect(lastPayload().contact_location).toBe('other')
    expect(lastPayload().page_type).toBe('listing')
  })

  it('respects an explicit bounded data-contact-location attribute', () => {
    window.history.pushState({}, '', '/')
    const flagged = insert('<div data-contact-location="home_section"><a href="tel:09126769048">تماس</a></div>')
    mount()
    click(flagged.querySelector('a')!)
    expect(lastPayload().contact_location).toBe('home_section')
  })

  it('uses current route after App Router client-side navigation', () => {
    mount()
    window.history.pushState({}, '', '/articles/second-slug')
    const body = insert('<div class="article-content"><a href="tel:09126769048">تماس</a></div>')
    click(body.querySelector('a')!)
    expect(lastPayload().page_type).toBe('article')
    expect(lastPayload().article_slug).toBe('second-slug')
  })

  it('excludes non-public routes (admin and auth callback)', () => {
    window.history.pushState({}, '', '/admin/login')
    const link = insert('<a href="tel:09126769048">تماس</a>')
    mount()
    click(link)
    expect(gtag).not.toHaveBeenCalled()

    window.history.pushState({}, '', '/auth/callback')
    click(link)
    expect(gtag).not.toHaveBeenCalled()
  })

  it('ignores unrelated telephone numbers, lookalike hosts, disabled elements and ordinary links', () => {
    mount()
    const wrap = insert(
      '<div>' +
        '<a id="provider" href="tel:02120117">مخابرات</a>' +
        '<a id="lookalike" href="https://wa.me.evil.com/989126769048">واتساپ</a>' +
        '<a id="disabled" href="tel:09126769048" aria-disabled="true">غیرفعال</a>' +
        '<a id="article" href="/articles/other">مقاله</a>' +
        '</div>',
    )
    for (const id of ['provider', 'lookalike', 'disabled', 'article']) {
      click(wrap.querySelector(`#${id}`)!)
    }
    expect(gtag).not.toHaveBeenCalled()
  })

  it('emits exactly one event per deliberate interaction and keeps repeated clicks distinct', () => {
    mount()
    const link = insert('<a href="tel:09126769048">تماس</a>')
    click(link)
    click(link)
    expect(gtag).toHaveBeenCalledTimes(2)
    expect(gtag.mock.calls.map((c) => c[1])).toEqual(['phone_click', 'phone_click'])
  })

  it('mounts a single listener under React Strict Mode', () => {
    mount(<StrictMode><ContactInteractionTracker analyticsDeployment="production" /></StrictMode>)
    const link = insert('<a href="tel:09126769048">تماس</a>')
    click(link)
    expect(gtag).toHaveBeenCalledTimes(1)
  })

  it('cleans up the listener on unmount', () => {
    mount()
    act(() => root.unmount())
    const link = insert('<a href="tel:09126769048">تماس</a>')
    click(link)
    expect(gtag).not.toHaveBeenCalled()
    // recreate root for afterEach cleanup
    root = createRoot(container)
    act(() => root.render(<div />))
  })

  it('an analytics exception does not interrupt normal contact behavior', () => {
    ;(window as any).gtag = () => {
      throw new Error('collect blocked')
    }
    mount()
    const link = insert('<a href="tel:09126769048">تماس</a>')
    const event = click(link)
    expect(event.defaultPrevented).toBe(false)
  })

  it('is a safe no-op before gtag becomes available (early click)', () => {
    delete (window as any).gtag
    mount()
    const link = insert('<a href="tel:09126769048">تماس</a>')
    const event = click(link)
    expect(event.defaultPrevented).toBe(false)
  })

  it('never prevents browser default behavior', () => {
    mount()
    const link = insert('<a href="https://wa.me/989126769048">واتساپ</a>')
    const event = click(link)
    expect(event.defaultPrevented).toBe(false)
    expect(lastEventName()).toBe('whatsapp_click')
  })

  it('never emits page views or duplicate config calls', () => {
    mount()
    const link = insert('<a href="tel:09126769048">تماس</a>')
    click(link)
    expect(gtag.mock.calls.every((c) => c[0] === 'event')).toBe(true)
    expect(gtag.mock.calls.map((c) => c[1])).toEqual(['phone_click'])
  })

  it('emits no contact event without consent but keeps the contact action usable', () => {
    clearConsentPreference()
    ;(window as any)[ANALYTICS_ENABLED_FLAG] = false
    ;(window as any)[GA4_DISABLE_PROPERTY] = true
    mount()
    const link = insert('<a href="tel:09126769048">تماس</a>')
    const event = click(link)
    expect(gtag).not.toHaveBeenCalled()
    expect(event.defaultPrevented).toBe(false)
  })

  it('stops contact events immediately after consent withdrawal', () => {
    mount()
    const link = insert('<a href="tel:09126769048">تماس</a>')
    click(link)
    expect(gtag).toHaveBeenCalledTimes(1)
    clearConsentPreference()
    ;(window as any)[ANALYTICS_ENABLED_FLAG] = false
    ;(window as any)[GA4_DISABLE_PROPERTY] = true
    click(link)
    expect(gtag).toHaveBeenCalledTimes(1)
  })

  it('leaks no contact event from private routes even with granted consent', () => {
    window.history.pushState({}, '', '/admin/login')
    mount()
    const link = insert('<a href="tel:09126769048">تماس</a>')
    click(link)
    expect(gtag).not.toHaveBeenCalled()

    window.history.pushState({}, '', '/auth/callback')
    click(link)
    expect(gtag).not.toHaveBeenCalled()
  })

  it('suppresses contact events in non-production deployments', () => {
    mount(<ContactInteractionTracker analyticsDeployment="non-production" />)
    const link = insert('<a href="tel:09126769048">تماس</a>')
    const event = click(link)
    expect(gtag).not.toHaveBeenCalled()
    expect(event.defaultPrevented).toBe(false)
  })

  it('still emits the approved payload after consent on a public route', () => {
    window.history.pushState({}, '', '/articles/example-slug')
    mount()
    const link = insert('<div class="article-content"><a href="tel:09126769048">تماس</a></div>')
    click(link.querySelector('a')!)
    expect(gtag).toHaveBeenCalledTimes(1)
    expect(lastEventName()).toBe('phone_click')
    expect(lastPayload()).toEqual({
      contact_channel: 'phone',
      contact_location: 'article_body',
      page_type: 'article',
      article_slug: 'example-slug',
    })
  })
})
