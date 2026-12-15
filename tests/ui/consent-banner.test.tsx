// @vitest-environment jsdom
import { act, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  ACCEPT_LABEL,
  BANNER_BODY,
  BANNER_TITLE,
  ConsentBanner,
  ConsentPreferenceControl,
  POLICY_LABEL,
  REJECT_LABEL,
} from '@/components/ConsentBanner'
import { CONSENT_STORAGE_KEY, readConsentPreference, writeConsentPreference } from '@/lib/consent'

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

beforeEach(() => {
  ;(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true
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

describe('Persian consent banner', () => {
  it('shows the approved Persian wording and all three actions when undecided', () => {
    mount()
    expect(container.textContent).toContain(BANNER_TITLE)
    expect(container.textContent).toContain(BANNER_BODY)
    expect(container.textContent).toContain(ACCEPT_LABEL)
    expect(container.textContent).toContain(REJECT_LABEL)
    expect(container.textContent).toContain(POLICY_LABEL)
    expect(container.querySelector('a[href="/privacy"]')).not.toBeNull()
    expect(container.querySelector('[role="region"]')?.getAttribute('dir')).toBeNull()
    expect(container.querySelector('.pointer-events-none[dir="rtl"]')).not.toBeNull()
  })

  it('gives acceptance and rejection identical, equally accessible styling', () => {
    mount()
    const accept = button(ACCEPT_LABEL)
    const reject = button(REJECT_LABEL)
    expect(accept.className).toBe(reject.className)
    expect(accept.getAttribute('type')).toBe('button')
    expect(reject.getAttribute('type')).toBe('button')
    expect(container.querySelectorAll('button')).toHaveLength(2)
  })

  it('explicit acceptance stores the preference and hides the banner', () => {
    mount()
    click(button(ACCEPT_LABEL))
    expect(readConsentPreference()).toBe('granted')
    expect(localStorage.getItem(CONSENT_STORAGE_KEY)).toBe('granted')
    expect(container.querySelector('[role="region"]')).toBeNull()
  })

  it('explicit rejection stores the preference and hides the banner', () => {
    mount()
    click(button(REJECT_LABEL))
    expect(readConsentPreference()).toBe('denied')
    expect(container.querySelector('[role="region"]')).toBeNull()
  })

  it('does not reappear when a valid preference is already stored', () => {
    writeConsentPreference('denied')
    mount()
    expect(container.querySelector('[role="region"]')).toBeNull()
    writeConsentPreference('granted')
    act(() => root.render(<ConsentBanner />))
    expect(container.querySelector('[role="region"]')).toBeNull()
  })

  it('behaves gracefully when localStorage is unavailable', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('SecurityError')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError')
    })
    expect(() => mount()).not.toThrow()
    expect(() => click(button(REJECT_LABEL))).not.toThrow()
    expect(container.querySelector('[role="region"]')).toBeNull()
  })
})

describe('privacy-page consent preference control', () => {
  it('allows withdrawal, change and re-acceptance', () => {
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
