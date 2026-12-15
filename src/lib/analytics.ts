// Minimal, typed analytics utility for the existing GA4 integration.
//
// GA4 is initialised once in GlobalClient.tsx (gtag/js + inline config). This
// module adds NO script, NO second config call, NO page_view and NO server-side
// credentials. It is SSR-safe, browser-safe, and a silent no-op when analytics
// is unavailable (ad blockers, connectivity, development, test without a mock).
//
// The only events emitted here are the two contact-intent events:
//   phone_click    — deliberate interaction with a valid business tel: link
//   whatsapp_click — deliberate interaction with the business wa.me link
// Neither represents a connected call, a delivered message, a qualified lead
// or an acquired customer.

import { SITE_PHONE_E164, SITE_WHATSAPP_HREF } from '@/lib/site'

export type ContactChannel = 'phone' | 'whatsapp'

export type ContactLocation =
  | 'emergency_banner'
  | 'article_sticky_cta'
  | 'article_body'
  | 'contact_page'
  | 'home_section'
  | 'other'

export type PageType = 'home' | 'article' | 'listing' | 'contact' | 'other'

const CONTACT_LOCATIONS: readonly ContactLocation[] = [
  'emergency_banner',
  'article_sticky_cta',
  'article_body',
  'contact_page',
  'home_section',
  'other',
]
const PAGE_TYPES: readonly PageType[] = ['home', 'article', 'listing', 'contact', 'other']

export function isContactLocation(value: unknown): value is ContactLocation {
  return typeof value === 'string' && CONTACT_LOCATIONS.includes(value as ContactLocation)
}

export function isPageType(value: unknown): value is PageType {
  return typeof value === 'string' && PAGE_TYPES.includes(value as PageType)
}

/** Business destination digits derived ONLY from the centralized site constant. */
const BUSINESS_E164_DIGITS = SITE_PHONE_E164.replace(/^\+/, '')
// +98... → local 0... (no second hardcoded number anywhere).
const BUSINESS_LOCAL_DIGITS = `0${BUSINESS_E164_DIGITS.slice(2)}`
const BUSINESS_WHATSAPP_URL = new URL(SITE_WHATSAPP_HREF)
const BUSINESS_WHATSAPP_HOST = BUSINESS_WHATSAPP_URL.host.toLowerCase()
const BUSINESS_WHATSAPP_DIGITS = BUSINESS_WHATSAPP_URL.pathname.replace(/^\//, '')

/** Persian (U+06F0-06F9) and Arabic (U+0660-0669) digits → ASCII digits. */
function normalizeDigits(value: string): string {
  return value
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
}

/**
 * Recognize a valid business telephone link. Accepts only the centralized
 * business number in international (+98... / 0098... / 98...) or local
 * (0912...) format, with optional spaces, hyphens, dots, parentheses and
 * Persian/Arabic digits. Rejects unrelated numbers and malformed destinations
 * (including provider/hotline numbers). Never transmits the raw href.
 */
export function isBusinessTelephoneHref(href: string): boolean {
  if (typeof href !== 'string') return false
  const raw = href.trim()
  if (!/^tel:/i.test(raw)) return false
  const value = normalizeDigits(raw.slice(4)).replace(/[\s\-().]/g, '')
  if (!/^\+?\d{6,15}$/.test(value)) return false
  let digits = value.replace(/^\+/, '')
  if (digits.startsWith('00')) digits = digits.slice(2)
  return digits === BUSINESS_E164_DIGITS || digits === BUSINESS_LOCAL_DIGITS
}

/**
 * Recognize the genuine business WhatsApp destination. Scheme must be https,
 * host exactly wa.me, path the business number. Query parameters (e.g. ?text=)
 * are ignored for recognition and never emitted; lookalike hosts, unrelated
 * numbers and non-HTTPS URLs are rejected.
 */
export function isBusinessWhatsAppHref(href: string): boolean {
  if (typeof href !== 'string' || !/^https:\/\//i.test(href.trim())) return false
  try {
    const url = new URL(href.trim())
    if (url.protocol !== 'https:') return false
    if (url.host.toLowerCase() !== BUSINESS_WHATSAPP_HOST) return false
    // Reject embedded URL credentials and non-default ports (deceptive URLs).
    if (url.username || url.password || url.port) return false
    const digits = normalizeDigits(url.pathname.replace(/^\//, '').replace(/[\s\-().]/g, ''))
    return digits === BUSINESS_WHATSAPP_DIGITS
  } catch {
    return false
  }
}

/** Classify an eligible href, or null when it is not a business contact link. */
export function matchContactHref(href: string): ContactChannel | null {
  if (isBusinessTelephoneHref(href)) return 'phone'
  if (isBusinessWhatsAppHref(href)) return 'whatsapp'
  return null
}

/** Bounded page-type classification for public routes only. */
export function classifyPageType(pathname: string): PageType {
  const path = stripQueryAndHash(pathname)
  if (path === '/') return 'home'
  if (path === '/articles') return 'listing'
  if (path === '/contact-us') return 'contact'
  if (/^\/articles\/[^/]+$/.test(path)) return 'article'
  return 'other'
}

/** Extract a safe article slug; never returns query strings, fragments or PII. */
export function extractArticleSlug(pathname: string): string | undefined {
  const path = stripQueryAndHash(pathname)
  const match = /^\/articles\/([a-z0-9]+(?:-[a-z0-9]+)*)$/.exec(path)
  return match?.[1]
}

function stripQueryAndHash(value: string): string {
  return value.split(/[?#]/, 1)[0] ?? ''
}

/** Non-public / authentication / admin surfaces are excluded from contact analytics. */
export function isPublicContactPath(pathname: string): boolean {
  const path = stripQueryAndHash(pathname)
  return !/^\/(admin|login|register|profile|api|auth)(\/|$)/.test(path)
}

export interface ContactInteraction {
  channel: ContactChannel
  location: ContactLocation
  pageType: PageType
  articleSlug?: string
}

type Gtag = (command: 'event', eventName: string, params: Record<string, string>) => void

type WindowWithGtag = Window & { gtag?: Gtag }

/** Explicitly bounded, non-identifying event parameters only. */
function buildEventParams(input: ContactInteraction): Record<string, string> {
  const params: Record<string, string> = {
    contact_channel: input.channel,
    contact_location: isContactLocation(input.location) ? input.location : 'other',
    page_type: isPageType(input.pageType) ? input.pageType : 'other',
  }
  if (input.articleSlug && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(input.articleSlug)) {
    params.article_slug = input.articleSlug
  }
  return params
}

/**
 * Dispatch one contact-intent event to the existing GA4 gtag. Silently no-ops
 * when SSR, development, gtag missing, gtag throws, or the analytics boundary
 * explicitly disables collection (no consent, non-public route, non-production).
 * Never delays or interferes with the customer's contact action.
 */
export function trackContactInteraction(
  input: ContactInteraction,
  options?: { enabled?: boolean },
): void {
  try {
    if (options?.enabled === false) return
    if (typeof window === 'undefined') return
    if (process.env.NODE_ENV === 'development') return
    const gtag = (window as WindowWithGtag).gtag
    if (typeof gtag !== 'function') return
    const eventName = input.channel === 'phone' ? 'phone_click' : 'whatsapp_click'
    gtag('event', eventName, buildEventParams(input))
  } catch {
    // Analytics failure must never surface to the customer or interrupt contact.
  }
}
