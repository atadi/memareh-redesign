// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { act, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const route = vi.hoisted(() => ({ pathname: '/' as string }))
vi.mock('next/navigation', () => ({ usePathname: () => route.pathname }))

import {
  ACCEPT_LABEL,
  BANNER_ACCEPT_LABEL,
  BANNER_BODY,
  BANNER_REJECT_LABEL,
  BANNER_TITLE,
  ConsentBanner,
  ConsentPreferenceControl,
  POLICY_LABEL,
  REJECT_LABEL,
  isPrivacyPolicyPath,
} from '@/components/ConsentBanner'
import {
  CONSENT_STORAGE_KEY,
  notifyConsentChange,
  readConsentPreference,
  writeConsentPreference,
} from '@/lib/consent'

const bannerSource = readFileSync(
  path.resolve(process.cwd(), 'src/components/ConsentBanner.tsx'),
  'utf8',
)

let container: HTMLDivElement
let root: Root

function mount(element: ReactNode = <ConsentBanner />) {
  act(() => root.render(element))
}

function button(label: string): HTMLButtonElement {
  const found = Array.from(container.querySelectorAll('button')).find(
    (b) => b.textContent === label,
  )
  if (!found) throw new Error(`button not found: ${label}`)
  return found as HTMLButtonElement
}

function click(el: Element) {
  act(() => el.dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true })))
}

function panel(): HTMLElement | null {
  return container.querySelector('[role="region"]')
}

beforeEach(() => {
  ;(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true
  route.pathname = '/'
  localStorage.clear()
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => root.unmount())
  document.body.innerHTML = ''
  vi.restoreAllMocks()
})

describe('Persian consent banner — approved shorter wording', () => {
  it('shows the approved Persian heading, description and actions when undecided', () => {
    expect(BANNER_TITLE).toBe('حریم خصوصی شما')
    expect(BANNER_BODY).toBe(
      'با اجازه شما، از ابزارهای تحلیل بازدید برای بهبود وب\u200cسایت استفاده می\u200cکنیم. رد این ابزارها تأثیری بر دریافت خدمات ندارد.',
    )
    mount()
    expect(container.textContent).toContain(BANNER_TITLE)
    expect(container.textContent).toContain(BANNER_BODY)
    expect(container.textContent).toContain(BANNER_ACCEPT_LABEL)
    expect(container.textContent).toContain(BANNER_REJECT_LABEL)
    expect(container.textContent).toContain(POLICY_LABEL)
    expect(container.querySelector('a[href="/privacy"]')).not.toBeNull()
    expect(container.querySelector('.pointer-events-none[dir="rtl"]')).not.toBeNull()
  })

  it('gives acceptance and rejection identical, equally accessible styling', () => {
    mount()
    const accept = button(BANNER_ACCEPT_LABEL)
    const reject = button(BANNER_REJECT_LABEL)
    expect(accept.className).toBe(reject.className)
    expect(accept.className).toContain('min-h-[40px]')
    expect(accept.getAttribute('type')).toBe('button')
    expect(reject.getAttribute('type')).toBe('button')
    expect(container.querySelectorAll('button')).toHaveLength(2)
    expect(bannerSource).not.toContain('forced')
  })

  it('explicit acceptance stores the preference and hides the banner', () => {
    mount()
    click(button(BANNER_ACCEPT_LABEL))
    expect(readConsentPreference()).toBe('granted')
    expect(localStorage.getItem(CONSENT_STORAGE_KEY)).toBe('granted')
    expect(panel()).toBeNull()
  })

  it('explicit rejection stores the preference and hides the banner', () => {
    mount()
    click(button(BANNER_REJECT_LABEL))
    expect(readConsentPreference()).toBe('denied')
    expect(panel()).toBeNull()
  })

  it('does not reappear when a valid preference is already stored', () => {
    writeConsentPreference('denied')
    mount()
    expect(panel()).toBeNull()
    writeConsentPreference('granted')
    act(() => root.render(<ConsentBanner />))
    expect(panel()).toBeNull()
  })

  it('behaves gracefully when localStorage is unavailable', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('SecurityError')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError')
    })
    expect(() => mount()).not.toThrow()
    expect(() => click(button(BANNER_REJECT_LABEL))).not.toThrow()
    expect(readConsentPreference()).toBeNull()
    expect(panel()).toBeNull()
  })

  it('re-reads consent from the consent-change event', () => {
    writeConsentPreference('granted')
    mount()
    expect(panel()).toBeNull()
    act(() => {
      localStorage.removeItem(CONSENT_STORAGE_KEY)
      notifyConsentChange(null)
    })
    expect(panel()).not.toBeNull()
  })
})

describe('desktop presentation', () => {
  it('is fixed bottom-right (physical), compact and never a centered full-width overlay', () => {
    mount()
    const wrapper = container.querySelector('.pointer-events-none[dir="rtl"]') as HTMLElement
    expect(wrapper.className).toContain('fixed')
    expect(wrapper.className).toContain('bottom-0')
    expect(wrapper.className).toContain('right-0')
    expect(wrapper.className).toContain('z-40')
    expect(wrapper.className).not.toContain('inset-x-0')
    expect(wrapper.className).not.toContain('justify-center')
    expect(bannerSource).not.toContain('inset-x-0')
    expect(panel()?.className).toContain('w-[400px]')
    expect(panel()?.className).toContain('max-w-full')
    expect(panel()?.className).toContain('rounded-2xl')
    expect(panel()?.className).toContain('sm:p-4')
  })

  it('applies ~65% background-only transparency with 2px backdrop blur', () => {
    mount()
    const section = panel() as HTMLElement
    expect(section.className).toContain('bg-white/65')
    expect(section.className).toContain('dark:bg-gray-900/65')
    expect(section.className).toContain('backdrop-blur-[2px]')
    expect(section.className).not.toContain('bg-white/85')
    expect(section.className).not.toContain('dark:bg-gray-900/85')
    expect(section.className).not.toContain('backdrop-blur-[7px]')
    expect(bannerSource).not.toContain('bg-white/85')
    expect(bannerSource).not.toContain('dark:bg-gray-900/85')
    expect(bannerSource).not.toContain('backdrop-blur-[7px]')
    expect(section.className).toContain('shadow-lg')
    expect(section.className).toContain('border-gray-200/80')
    // No whole-component opacity: text and buttons stay fully opaque.
    expect(section.className).not.toMatch(/\bopacity-/)
    expect(bannerSource).not.toMatch(/\bopacity-/)
    expect(section.querySelector('h2')?.className).toContain('text-gray-900')
    expect(section.querySelector('p')?.className).toContain('text-gray-700')
  })

  it('has no opaque parent or child background overriding the panel transparency', () => {
    mount()
    const wrapper = container.querySelector('.pointer-events-none[dir="rtl"]') as HTMLElement
    expect(wrapper.className).not.toMatch(/\bbg-/)
    const section = panel() as HTMLElement
    // Exactly one background utility pair on the panel itself.
    expect(section.className.match(/\bbg-white\/65\b/g)).toHaveLength(1)
    expect(section.className.match(/\bdark:bg-gray-900\/65\b/g)).toHaveLength(1)
    // Text and link children have no background at all.
    for (const child of ['h2', 'p', 'a[href="/privacy"]']) {
      expect(section.querySelector(child)?.className).not.toMatch(/\bbg-/)
    }
    // Buttons keep their intentionally solid, unchanged styling (small controls,
    // not an overlay covering the panel).
    expect(button(BANNER_ACCEPT_LABEL).className).toContain('bg-white')
    expect(button(BANNER_REJECT_LABEL).className).toContain('bg-white')
  })

  it('stays below the sticky top contact controls (z-50) with no bottom contact CTA collision', () => {
    mount()
    const globalClient = readFileSync(
      path.resolve(process.cwd(), 'src/components/GlobalClient.tsx'),
      'utf8',
    )
    expect(globalClient).toContain('sticky top-0 z-50')
    const wrapper = container.querySelector('.pointer-events-none[dir="rtl"]') as HTMLElement
    expect(wrapper.className).toContain('z-40')
    expect(wrapper.className).not.toContain('z-50')
    expect(panel()?.className).not.toContain('z-50')
    // All telephone/WhatsApp/emergency controls live in the top sticky header.
    expect(globalClient).toContain('<EmergencyBanner />')
    expect(globalClient).toContain('<ArticleStickyCTA />')
  })
})

describe('mobile presentation', () => {
  it('uses compact padding, 12px body text, horizontal buttons and no ordinary scrolling', () => {
    mount()
    const section = panel() as HTMLElement
    expect(section.className).toContain('p-3')
    expect(section.className).toContain('sm:p-4')
    expect(section.querySelector('p')?.className).toContain('text-[12px]')
    expect(section.querySelector('p')?.className).toContain('leading-5')
    expect(section.className).toContain('max-h-[calc(100dvh-24px)]')
    expect(section.className).not.toContain('max-h-[40vh]')
    const actions = section.querySelector('div.flex')
    expect(actions?.className).toContain('flex-wrap')
    expect(actions?.className).not.toContain('flex-col')
    const wrapper = container.querySelector('.pointer-events-none[dir="rtl"]') as HTMLElement
    expect(wrapper.className).toContain('env(safe-area-inset-bottom)')
    expect(wrapper.className).toContain('max-w-full')
    expect(section.className).toContain('max-w-full')
  })
})

describe('privacy route banner suppression', () => {
  it('recognizes /privacy including trailing slash and query/fragment variants', () => {
    for (const p of ['/privacy', '/privacy/', '/privacy?ref=footer', '/privacy/#section', '/privacy/?x=1']) {
      expect(isPrivacyPolicyPath(p)).toBe(true)
    }
    for (const p of ['/', '/articles', '/articles/privacy', '/privacy-policy', '/contact-us', '']) {
      expect(isPrivacyPolicyPath(p)).toBe(false)
    }
  })

  it('hides the floating banner on /privacy without changing consent', () => {
    route.pathname = '/privacy'
    mount()
    expect(panel()).toBeNull()
    expect(readConsentPreference()).toBeNull()
    expect(localStorage.getItem(CONSENT_STORAGE_KEY)).toBeNull()
  })

  it('restores the banner when returning to a public page without a preference', () => {
    route.pathname = '/privacy'
    mount()
    expect(panel()).toBeNull()
    act(() => {
      route.pathname = '/'
      root.render(<ConsentBanner />)
    })
    expect(panel()).not.toBeNull()
    expect(readConsentPreference()).toBeNull()
  })

  it('keeps the banner hidden after acceptance or rejection when returning', () => {
    route.pathname = '/'
    mount()
    click(button(BANNER_ACCEPT_LABEL))
    expect(panel()).toBeNull()
    act(() => {
      route.pathname = '/privacy'
      root.render(<ConsentBanner />)
    })
    expect(panel()).toBeNull()
    act(() => {
      route.pathname = '/articles'
      root.render(<ConsentBanner />)
    })
    expect(panel()).toBeNull()
    expect(readConsentPreference()).toBe('granted')
  })

  it('does not grant, reject or reset consent from navigation', () => {
    route.pathname = '/'
    mount()
    for (const p of ['/privacy', '/privacy/', '/articles', '/']) {
      act(() => {
        route.pathname = p
        root.render(<ConsentBanner />)
      })
      expect(readConsentPreference()).toBeNull()
    }
    expect(panel()).not.toBeNull()
  })
})

describe('privacy-page consent preference control', () => {
  it('remains functional and is the only control set on the privacy page', () => {
    writeConsentPreference('granted')
    mount(<ConsentPreferenceControl />)
    expect(container.querySelectorAll('button')).toHaveLength(3)
    expect(container.querySelector('[role="group"]')?.getAttribute('aria-label')).toBe(
      'مدیریت ترجیحات حریم خصوصی',
    )
    click(button(REJECT_LABEL))
    expect(readConsentPreference()).toBe('denied')
    click(button('بازنشانی انتخاب'))
    expect(readConsentPreference()).toBeNull()
    click(button(ACCEPT_LABEL))
    expect(readConsentPreference()).toBe('granted')
  })
})
