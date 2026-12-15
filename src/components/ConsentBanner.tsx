'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import {
  CONSENT_CHANGE_EVENT,
  clearConsentPreference,
  consentChangePreference,
  notifyConsentChange,
  readConsentPreference,
  writeConsentPreference,
  type ConsentPreference,
} from '@/lib/consent'

export const BANNER_TITLE = 'حریم خصوصی شما برای ما اهمیت دارد'
export const BANNER_BODY =
  'وب\u200cسایت معماره با اجازه شما از ابزارهای تحلیل بازدید و بررسی عملکرد سایت استفاده می\u200cکند تا بتوانیم خدمات و تجربه کاربری را بهبود دهیم. پذیرش یا رد این ابزارها تأثیری بر دسترسی شما به خدمات، تماس تلفنی یا ارتباط از طریق واتساپ ندارد.'
export const ACCEPT_LABEL = 'پذیرش ابزارهای تحلیل'
export const REJECT_LABEL = 'رد ابزارهای تحلیل'
export const POLICY_LABEL = 'سیاست حریم خصوصی'

/** Identical styling for both choices: neither is made visually dominant. */
const CHOICE_CLASS =
  'inline-flex items-center justify-center rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-800 hover:bg-gray-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 transition-colors dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100 dark:hover:bg-gray-700'

/**
 * Persian RTL consent banner. Fixed and out of flow (no layout shift), below
 * the sticky header (z-40 vs z-50), transparent outside its own panel so it
 * never blocks navigation or contact buttons. Renders only when no valid
 * preference is stored, after hydration.
 */
export function ConsentBanner() {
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

  if (preference !== null) return null

  return (
    <div
      className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center px-3 pb-3"
      dir="rtl"
    >
      <section
        role="region"
        aria-label={BANNER_TITLE}
        className="pointer-events-auto max-h-[40vh] w-full max-w-3xl overflow-y-auto rounded-xl border border-gray-200 bg-white p-4 shadow-xl dark:border-gray-700 dark:bg-gray-900"
      >
        <h2 className="mb-2 text-base font-bold text-gray-900 dark:text-gray-50">{BANNER_TITLE}</h2>
        <p className="mb-4 text-sm leading-7 text-gray-700 dark:text-gray-200">{BANNER_BODY}</p>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className={CHOICE_CLASS} onClick={() => choose('granted')}>
            {ACCEPT_LABEL}
          </button>
          <button type="button" className={CHOICE_CLASS} onClick={() => choose('denied')}>
            {REJECT_LABEL}
          </button>
          <Link
            href="/privacy"
            className="mr-auto px-2 py-2 text-sm font-medium text-blue-700 underline underline-offset-4 hover:text-blue-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:text-blue-300 dark:hover:text-blue-200"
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
