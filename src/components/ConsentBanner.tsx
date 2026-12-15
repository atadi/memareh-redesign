'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  CONSENT_CHANGE_EVENT,
  clearConsentPreference,
  consentChangePreference,
  notifyConsentChange,
  readConsentPreference,
  writeConsentPreference,
  type ConsentPreference,
} from '@/lib/consent'

export const BANNER_TITLE = 'حریم خصوصی شما'
export const BANNER_BODY =
  'با اجازه شما، از ابزارهای تحلیل بازدید برای بهبود وب\u200cسایت استفاده می\u200cکنیم. رد این ابزارها تأثیری بر دریافت خدمات ندارد.'
export const BANNER_ACCEPT_LABEL = 'پذیرش'
export const BANNER_REJECT_LABEL = 'رد کردن'
export const POLICY_LABEL = 'سیاست حریم خصوصی'
/** Longer labels for the inline /privacy controls (approved policy placeholders). */
export const ACCEPT_LABEL = 'پذیرش ابزارهای تحلیل'
export const REJECT_LABEL = 'رد ابزارهای تحلیل'

/** Identical styling for both choices: neither is made visually dominant. */
const CHOICE_CLASS =
  'inline-flex min-h-[40px] items-center justify-center rounded-lg border border-gray-300 bg-white px-3 py-2 text-xs font-medium text-gray-800 hover:bg-gray-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 transition-colors sm:text-sm dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100 dark:hover:bg-gray-700'

/**
 * Privacy route detection for banner suppression. Handles trailing slashes and
 * defensive query/fragment stripping (usePathname already excludes the query).
 */
export function isPrivacyPolicyPath(pathname: string): boolean {
  const path = (pathname ?? '').split(/[?#]/, 1)[0].replace(/\/+$/, '')
  return path === '/privacy'
}

/**
 * Compact Persian RTL consent banner.
 *
 * - Fixed bottom-RIGHT (physical `right-0`/`bottom-0`; no RTL logical or
 *   centered full-width overlay), z-40 below the sticky top header (z-50)
 *   that holds every telephone / WhatsApp / emergency contact control.
 * - ~65% opaque background ONLY (text and buttons stay fully opaque) with a
 *   2px backdrop blur; underlying content remains partially visible.
 * - Compact mobile footprint (p-3, 12px body text, horizontal buttons,
 *   >=40px touch targets, no ordinary-viewport scrolling, safe-area inset).
 * - Suppressed entirely on /privacy so the whole policy can be read; the
 *   inline ConsentPreferenceControl is the only control set there.
 */
export function ConsentBanner() {
  const pathname = usePathname() ?? ''
  const [preference, setPreference] = useState<ConsentPreference | null | 'loading'>('loading')

  useEffect(() => {
    setPreference(readConsentPreference())
    const sync = (event: Event) => setPreference(consentChangePreference(event))
    window.addEventListener(CONSENT_CHANGE_EVENT, sync)
    window.addEventListener('storage', sync)
    return () => {
      window.removeEventListener(CONSENT_CHANGE_EVENT, sync)
      window.removeEventListener('storage', sync)
    }
  }, [])

  const choose = (value: ConsentPreference) => {
    // If localStorage is unavailable the choice only hides the banner in this
    // tab; no consent is established, so analytics stays disabled.
    writeConsentPreference(value)
    setPreference(value)
    notifyConsentChange(value)
  }

  if (preference !== null || isPrivacyPolicyPath(pathname)) return null

  return (
    <div
      className="pointer-events-none fixed bottom-0 right-0 z-40 max-w-full p-3 pb-[calc(12px+env(safe-area-inset-bottom))]"
      dir="rtl"
    >
      <section
        role="region"
        aria-label={BANNER_TITLE}
        className="pointer-events-auto max-h-[calc(100dvh-24px)] w-[400px] max-w-full overflow-y-auto rounded-2xl border border-gray-200/80 bg-white/65 p-3 shadow-lg backdrop-blur-[2px] sm:p-4 dark:border-gray-700/80 dark:bg-gray-900/65"
      >
        <h2 className="mb-1 text-sm font-bold text-gray-900 sm:text-base dark:text-gray-50">
          {BANNER_TITLE}
        </h2>
        <p className="mb-2 text-[12px] leading-5 text-gray-700 sm:mb-3 sm:text-[13px] sm:leading-6 dark:text-gray-200">
          {BANNER_BODY}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className={CHOICE_CLASS} onClick={() => choose('granted')}>
            {BANNER_ACCEPT_LABEL}
          </button>
          <button type="button" className={CHOICE_CLASS} onClick={() => choose('denied')}>
            {BANNER_REJECT_LABEL}
          </button>
          <Link
            href="/privacy"
            className="ml-auto px-1 py-2 text-xs font-medium text-blue-700 underline underline-offset-4 hover:text-blue-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 sm:text-sm dark:text-blue-300 dark:hover:text-blue-200"
          >
            {POLICY_LABEL}
          </Link>
        </div>
      </section>
    </div>
  )
}

/** Functional controls for /privacy (exactly one set; presentation is owned by the policy page). */
export function ConsentPreferenceControl() {
  const change = (value: ConsentPreference | null) => {
    if (value === null) clearConsentPreference()
    else writeConsentPreference(value)
    // Notify the banner and the analytics boundary; with unavailable storage
    // no consent is established and analytics remains disabled.
    notifyConsentChange(value)
  }

  return (
    <div role="group" aria-label="مدیریت ترجیحات حریم خصوصی" className="flex flex-wrap gap-2">
      <button type="button" className={CHOICE_CLASS} onClick={() => change('granted')}>
        {ACCEPT_LABEL}
      </button>
      <button type="button" className={CHOICE_CLASS} onClick={() => change('denied')}>
        {REJECT_LABEL}
      </button>
      <button type="button" className={CHOICE_CLASS} onClick={() => change(null)}>
        بازنشانی انتخاب
      </button>
    </div>
  )
}

export default ConsentBanner
