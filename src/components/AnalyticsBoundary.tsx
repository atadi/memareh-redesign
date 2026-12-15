'use client'

import { useEffect, useRef, useState } from 'react'
import Script from 'next/script'
import { usePathname } from 'next/navigation'
import { Analytics, type BeforeSendEvent } from '@vercel/analytics/next'
import {
  ANALYTICS_ENABLED_FLAG,
  CONSENT_MODE_DEFAULT,
  CONSENT_MODE_DENIED,
  CONSENT_MODE_GRANTED,
  GA4_DISABLE_PROPERTY,
  GA4_MEASUREMENT_ID,
  explicitPageLocation,
  resolveAnalyticsState,
  sanitizeVercelEvent,
  type AnalyticsDeployment,
} from '@/lib/analytics-boundary'
import {
  CONSENT_CHANGE_EVENT,
  readConsentPreference,
  type ConsentPreference,
} from '@/lib/consent'

/**
 * The single analytics boundary for the whole app (Basic Consent Mode).
 *
 * - No Google tag, inline config or Vercel Analytics component exists until a
 *   stored explicit opt-in is observed on an eligible public route of the
 *   approved production website. `beforeInteractive` consent defaults and the
 *   documented `ga-disable-G-EVR583NXGN` flag live in src/app/layout.tsx.
 * - Once initialized, the scripts are NEVER unmounted (React unmount does not
 *   remove an already loaded analytics script). Suppression instead uses:
 *     (1) the documented GA4 disable flag, (2) Consent Mode update denied,
 *     (3) the authoritative runtime flag read by the contact tracker,
 *     (4) no explicit page_view and no other events from this app, and
 *     (5) Vercel Analytics beforeSend returning null.
 * - A single deterministic ordered initialization routine queues
 *   `js` -> `set` -> `config` (`send_page_view: false`) through the existing
 *   gtag/dataLayer queue BEFORE the first explicit page_view; the route is
 *   marked as tracked only after the command is successfully dispatched.
 *   `send_page_view: false` + one explicit canonical page_view per eligible
 *   route (only allowlisted campaign query parameters are retained) avoids
 *   duplicate initial and route-change page views.
 */
type BoundaryWindow = Window & {
  dataLayer?: unknown[]
  gtag?: (...args: unknown[]) => void
  [key: string]: any
}

/**
 * Deterministic GA4 initialization using the existing gtag queue: all three
 * commands are queued in order and processed by gtag.js when it loads. This
 * replaces the inline afterInteractive config Script, whose execution could
 * occur after an explicit page_view had already been queued.
 */
function queueGa4Initialization(w: BoundaryWindow): void {
  const gtag = w.gtag
  if (typeof gtag !== 'function') throw new Error('gtag queue unavailable')
  gtag('js', new Date())
  gtag('set', 'allow_google_signals', false)
  gtag('config', GA4_MEASUREMENT_ID, { send_page_view: false })
}

export function AnalyticsBoundary({
  deployment,
  hostname,
}: {
  deployment: AnalyticsDeployment
  /** Injectable for tests; production always uses the real browser hostname. */
  hostname?: string
}) {
  const pathname = usePathname() ?? '/'
  const [hydrated, setHydrated] = useState(false)
  const [preference, setPreference] = useState<ConsentPreference | null>(null)
  const [shouldInit, setShouldInit] = useState(false)
  const initialized = useRef(false)
  const consentDefaultSet = useRef(false)
  const lastAllowed = useRef<boolean | null>(null)
  const lastPageView = useRef<string | null>(null)
  const allowedRef = useRef(false)

  useEffect(() => {
    setPreference(readConsentPreference())
    setHydrated(true)
    // The analytics boundary accepts ONLY a valid stored preference. A
    // consent-change event's in-memory detail is for the banner UI: with
    // unavailable localStorage no consent is established -> analytics off.
    const sync = () => setPreference(readConsentPreference())
    window.addEventListener(CONSENT_CHANGE_EVENT, sync)
    window.addEventListener('storage', sync)
    return () => {
      window.removeEventListener(CONSENT_CHANGE_EVENT, sync)
      window.removeEventListener('storage', sync)
    }
  }, [])

  const runtimeHostname = hostname ?? (typeof window === 'undefined' ? '' : window.location.hostname)
  const state = resolveAnalyticsState({
    preference,
    pathname,
    hostname: runtimeHostname,
    deployment,
  })
  // Hydration-safe: no analytics decision is taken before the client reads the
  // stored preference, so SSR and the first client render agree on "disabled".
  const allowed = hydrated && state.allowed
  allowedRef.current = allowed

  useEffect(() => {
    if (typeof window === 'undefined') return
    const w = window as BoundaryWindow
    if (!w.dataLayer) w.dataLayer = []
    if (typeof w.gtag !== 'function') {
      // Same shape as Google's documented gtag shim (pushes `arguments`).
      w.gtag = function gtag() {
        // eslint-disable-next-line prefer-rest-params -- gtag.js expects the arguments object in dataLayer
        w.dataLayer!.push(arguments)
      }
    }
    if (!consentDefaultSet.current) {
      // Basic Consent Mode: defaults BEFORE any tag or config call.
      w.gtag('consent', 'default', CONSENT_MODE_DEFAULT)
      consentDefaultSet.current = true
    }

    // Reliable runtime suppression; not dependent on Script unmounting.
    w[GA4_DISABLE_PROPERTY] = !allowed
    w[ANALYTICS_ENABLED_FLAG] = allowed
    if (lastAllowed.current !== allowed) {
      w.gtag('consent', 'update', allowed ? CONSENT_MODE_GRANTED : CONSENT_MODE_DENIED)
      lastAllowed.current = allowed
    }

    if (!allowed) {
      lastPageView.current = null
      return
    }
    if (!initialized.current) {
      // 1-4: consent defaults, explicit consent, eligibility (above), then
      // ordered destination configuration through the gtag queue. React state
      // is NOT used as a proxy for tag initialization.
      try {
        queueGa4Initialization(w)
      } catch {
        return
      }
      initialized.current = true
      setShouldInit(true) // only renders the gtag.js loader + <Analytics />
    }
    // Exactly one page_view for this route, including after StrictMode effects.
    // 5: dispatched AFTER configuration; marked tracked only on success.
    if (lastPageView.current === pathname) return
    try {
      w.gtag!('event', 'page_view', {
        page_location: explicitPageLocation(pathname, w.location.search),
      })
      lastPageView.current = pathname
    } catch {
      // A failed dispatch must not mark the route as tracked.
    }
  }, [allowed, pathname])

  return (
    <>
      {shouldInit && (
        <>
          <Script
            src={`https://www.googletagmanager.com/gtag/js?id=${GA4_MEASUREMENT_ID}`}
            strategy="afterInteractive"
          />
          <Analytics
            beforeSend={(event: BeforeSendEvent) => sanitizeVercelEvent(event, allowedRef.current)}
          />
        </>
      )}
    </>
  )
}

export default AnalyticsBoundary
