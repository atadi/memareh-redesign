// Pure, SSR-safe decision layer for the analytics boundary (Basic Consent Mode).
//
// Analytics collection is allowed ONLY when all four conditions hold:
//   1. the deployment is the approved production website (VERCEL_ENV=production
//      AND canonical site URL equals the owner-verified website),
//   2. the actual browser hostname is the owner-verified canonical host,
//   3. the current App Router path is a public (non-admin, non-auth) route,
//   4. the visitor explicitly accepted analytics (localStorage preference).
//
// No analytics script, config call or event is produced when any condition is
// false. This module has no React/Next imports so it is testable in Node.

import { isPublicContactPath } from '@/lib/analytics'
import { readConsentPreference } from '@/lib/consent'

export const GA4_MEASUREMENT_ID = 'G-EVR583NXGN'
/** Google's documented per-measurement-ID opt-out property. */
export const GA4_DISABLE_PROPERTY = `ga-disable-${GA4_MEASUREMENT_ID}`
/** Authoritative runtime flag written only by AnalyticsBoundary. */
export const ANALYTICS_ENABLED_FLAG = '__memarehAnalyticsEnabled'

/** Owner-verified website / canonical origin (Phase 10B.3 owner GA4 report). */
export const APPROVED_SITE_URL = 'https://www.memareh.com'
export const APPROVED_ANALYTICS_HOST = 'www.memareh.com'

export type AnalyticsDeployment = 'production' | 'non-production'

export type AnalyticsBoundaryReason =
  | 'allowed'
  | 'non-production-environment'
  | 'unapproved-hostname'
  | 'private-route'
  | 'no-consent'
  | 'rejected'

export interface AnalyticsBoundaryState {
  allowed: boolean
  reason: AnalyticsBoundaryReason
}

/**
 * Vercel supplies VERCEL_ENV as a system environment variable (no project
 * setting or env-var change). It is undefined in local dev and in CI builds,
 * so those environments cannot be mistaken for the production website.
 */
export function isApprovedAnalyticsDeployment(
  vercelEnv: string | undefined,
  siteUrl: string,
): AnalyticsDeployment {
  return vercelEnv === 'production' && siteUrl === APPROVED_SITE_URL
    ? 'production'
    : 'non-production'
}

/** Same prefix set as the contact tracker; no second, divergent route list. */
export function isPublicAnalyticsPath(pathname: string): boolean {
  return isPublicContactPath(pathname)
}

export function resolveAnalyticsState(input: {
  preference: 'granted' | 'denied' | null
  pathname: string
  hostname: string
  deployment: AnalyticsDeployment
}): AnalyticsBoundaryState {
  if (input.deployment !== 'production') {
    return { allowed: false, reason: 'non-production-environment' }
  }
  if (input.hostname !== APPROVED_ANALYTICS_HOST) {
    return { allowed: false, reason: 'unapproved-hostname' }
  }
  if (!isPublicAnalyticsPath(input.pathname)) {
    return { allowed: false, reason: 'private-route' }
  }
  if (input.preference !== 'granted') {
    return {
      allowed: false,
      reason: input.preference === 'denied' ? 'rejected' : 'no-consent',
    }
  }
  return { allowed: true, reason: 'allowed' }
}

/**
 * Contact events additionally require the boundary's live runtime flag, the
 * documented GA4 disable flag to be off, and a granted stored preference.
 * This keeps the tracker consistent with the boundary after route navigation
 * and consent withdrawal without re-deriving the environment decision.
 */
export function analyticsBoundaryAllowsContactEvents(w: Window | undefined): boolean {
  try {
    if (!w) return false
    const flags = w as unknown as Record<string, unknown>
    return (
      flags[ANALYTICS_ENABLED_FLAG] === true &&
      flags[GA4_DISABLE_PROPERTY] !== true &&
      readConsentPreference() === 'granted'
    )
  } catch {
    return false
  }
}

/** Consent Mode v2: advertising-related consent is ALWAYS denied. */
export const CONSENT_MODE_DEFAULT: Record<string, 'denied'> = {
  ad_storage: 'denied',
  ad_user_data: 'denied',
  ad_personalization: 'denied',
  analytics_storage: 'denied',
}

export const CONSENT_MODE_GRANTED: Record<string, 'granted' | 'denied'> = {
  ad_storage: 'denied',
  ad_user_data: 'denied',
  ad_personalization: 'denied',
  analytics_storage: 'granted',
}

export const CONSENT_MODE_DENIED: Record<string, 'denied'> = CONSENT_MODE_DEFAULT

/** Canonical page_location for explicit page_view events.
 *
 * The path is always query/fragment-free. A small allowlist of non-sensitive
 * campaign parameters is carried over so legitimate UTM/gclid attribution is
 * not lost; every other query key (including all 15 owner-redacted keys) is
 * dropped rather than re-exposed. Values are decoded, validated and re-encoded.
 */
export const ATTRIBUTION_QUERY_KEYS: readonly string[] = [
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'gclid',
]
const SAFE_ATTRIBUTION_VALUE = /^[A-Za-z0-9._-]{1,100}$/

export function explicitPageLocation(
  pathname: string,
  search: string = '',
  origin: string = APPROVED_SITE_URL,
): string {
  const raw = typeof pathname === 'string' ? pathname : '/'
  const pathPart = raw.split(/[?#]/, 1)[0] || '/'
  const embedded = raw.includes('?') ? raw.slice(raw.indexOf('?')).split('#', 1)[0] : ''
  const rawSearch = search || embedded
  const params = new URLSearchParams(rawSearch.startsWith('?') ? rawSearch.slice(1) : rawSearch)
  const kept: string[] = []
  for (const key of ATTRIBUTION_QUERY_KEYS) {
    const value = params.get(key)
    if (value && SAFE_ATTRIBUTION_VALUE.test(value)) {
      kept.push(`${key}=${encodeURIComponent(value)}`)
    }
  }
  const path = pathPart.startsWith('/') ? pathPart : `/${pathPart}`
  return kept.length > 0 ? `${origin}${path}?${kept.join('&')}` : `${origin}${path}`
}

/**
 * Vercel Analytics beforeSend: fail closed when the boundary disallows
 * collection, and strip every non-allowlisted query parameter from the URL
 * before the event is transmitted.
 */
export function sanitizeVercelEvent<T extends { url: string }>(
  event: T,
  allowed: boolean,
): T | null {
  if (!shouldSendVercelEvent(event, allowed)) return null
  try {
    const url = new URL(event.url)
    return { ...event, url: explicitPageLocation(url.pathname, url.search, url.origin) }
  } catch {
    return null
  }
}

/**
 * Vercel Analytics beforeSend gate. Docs: returning null ignores the event and
 * no data is sent. Fails closed on unparsable URLs.
 */
export function shouldSendVercelEvent(event: { url: string }, allowed: boolean): boolean {
  if (!allowed) return false
  try {
    const url = new URL(event.url)
    return url.hostname === APPROVED_ANALYTICS_HOST && isPublicAnalyticsPath(url.pathname)
  } catch {
    return false
  }
}
