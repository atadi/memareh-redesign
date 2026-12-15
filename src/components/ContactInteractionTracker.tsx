'use client'

import { useEffect } from 'react'
import {
  classifyPageType,
  extractArticleSlug,
  isContactLocation,
  isPublicContactPath,
  matchContactHref,
  trackContactInteraction,
  type ContactLocation,
} from '@/lib/analytics'
import {
  analyticsBoundaryAllowsContactEvents,
  type AnalyticsDeployment,
} from '@/lib/analytics-boundary'

/**
 * The single contact-interaction tracker for the whole app. One document-level
 * delegated click listener (capture phase) covers every contact surface:
 * shared CTAs, the emergency banner, homepage sections, the contact page, and
 * server-rendered / ISR database-backed article HTML (ArticleContent renders
 * via dangerouslySetInnerHTML — no article record or component is modified).
 *
 * One deliberate interaction produces exactly one event. Keyboard activation
 * of an anchor generates a click event, so no keydown listener is needed.
 * The listener never calls preventDefault / stopPropagation and never waits for
 * analytics, so the dialer / WhatsApp / normal navigation behave unchanged.
 * On desktop the EmergencyBanner shows a toast instead of launching a call —
 * that is still a deliberate contact interaction and is counted (see below).
 */

/** Explicit, bounded classification via a future-safe data attribute. */
function flaggedLocation(anchor: Element): ContactLocation | undefined {
  const flagged = anchor.closest<HTMLElement>('[data-contact-location]')
  const value = flagged?.dataset.contactLocation
  return isContactLocation(value) ? value : undefined
}

/**
 * Classify where the interaction happened using stable DOM structure and the
 * current route only — no CSS text parsing, no DOM text, no query strings.
 * Unreliable cases fall back to `other`.
 */
function classifyContactLocation(anchor: Element, pathname: string): ContactLocation {
  const flagged = flaggedLocation(anchor)
  if (flagged) return flagged

  // The emergency top bar is the red container prepended by GlobalClient;
  // it is present on every public route (its desktop click handler shows a
  // toast with the contact number; on mobile the tel: link opens the dialer).
  if (anchor.closest('.bg-red-600')) return 'emergency_banner'

  if (pathname === '/contact-us') return 'contact_page'

  if (classifyPageType(pathname) === 'article') {
    if (anchor.closest('header')) return 'article_sticky_cta'
    if (anchor.closest('.article-content')) return 'article_body'
    return 'other'
  }

  if (pathname === '/') return 'home_section'
  return 'other'
}

export function ContactInteractionTracker({
  analyticsDeployment = 'non-production',
}: {
  analyticsDeployment?: AnalyticsDeployment
}) {
  useEffect(() => {
    // Lightweight same-event duplicate protection (Strict Mode / remount safe:
    // each effect instance owns its own WeakSet, and cleanup removes the listener).
    const seen = new WeakSet<Event>()

    const onClick = (event: Event) => {
      try {
        if (seen.has(event)) return
        const target = event.target
        if (!(target instanceof Element)) return
        const anchor = target.closest('a[href]')
        if (!anchor) return
        if (anchor.closest('[disabled], [aria-disabled="true"]')) return
        const channel = matchContactHref(anchor.getAttribute('href') ?? '')
        if (!channel) return
        seen.add(event)

        // window.location.pathname reflects the current App Router route after
        // client-side navigation; it can never contain a query string.
        const pathname = (typeof window !== 'undefined' ? window.location.pathname : '/')
          .split(/[?#]/, 1)[0] ?? '/'
        if (!isPublicContactPath(pathname)) return

        trackContactInteraction(
          {
            channel,
            location: classifyContactLocation(anchor, pathname),
            pageType: classifyPageType(pathname),
            articleSlug: extractArticleSlug(pathname),
          },
          {
            // Consent + environment + eligible-route boundary; never affects
            // the contact action itself.
            enabled:
              analyticsDeployment === 'production' &&
              analyticsBoundaryAllowsContactEvents(window),
          },
        )
      } catch {
        // Analytics must never break a customer contact interaction.
      }
    }

    document.addEventListener('click', onClick, true)
    return () => document.removeEventListener('click', onClick, true)
  }, [analyticsDeployment])

  return null
}

export default ContactInteractionTracker
