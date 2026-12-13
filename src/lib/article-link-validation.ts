// Read-only internal-link validation for article publication.
//
// This module deliberately performs NO network requests and NEVER rewrites
// HTML. It uses the existing sanitize-html parser (already the write-time HTML
// boundary for articles) only to extract href values, then classifies them
// against an in-memory catalog supplied by the caller.

import sanitizeHtmlLib from 'sanitize-html'
import type { PublicRedirect } from '@/lib/public-redirects'
import { isValidArticleSlug } from '@/lib/article-urls'

/** Resolve document-relative hrefs from the page that actually renders them. */
function articlePageUrl(siteUrl: string, ownSlug?: string | null): string {
  return ownSlug && isValidArticleSlug(ownSlug)
    ? `${siteUrl}/articles/${ownSlug}`
    : siteUrl
}

export const ARTICLE_LINK_SITE_URL = 'https://www.memareh.com'
const DEFAULT_SITE_URL = ARTICLE_LINK_SITE_URL
const SITE_HOSTS = new Set(['memareh.com', 'www.memareh.com'])
const KNOWN_PUBLIC_PATHS = new Set(['/', '/articles', '/contact-us'])
const UNSAFE_HREF_RE = /^\s*(javascript|data|vbscript):/i
const IGNORED_SCHEME_RE = /^(mailto|tel|sms):/i

export interface ArticleLinkCatalog {
  published: Iterable<string>
  unpublished?: Iterable<string>
}

export interface ArticleLinkValidationInput {
  html: string
  originalHtml?: string | null
  ownSlug?: string | null
  nextStatus: string
  catalog: ArticleLinkCatalog
  redirects: PublicRedirect[]
  siteUrl?: string
  /** True only when Supabase reports the stored row is already published. */
  isExistingPublished?: boolean
}

export type ArticleLinkIssueCode =
  | 'invalid-article'
  | 'unpublished-article'
  | 'unknown-route'
  | 'self-link'
  | 'redirect-link'
  | 'invalid-redirect-destination'
  | 'legacy-invalid-link'
  | 'increased-invalid-link'
  | 'unsafe-href'
  | 'malformed-href'

export interface ArticleLinkIssue {
  code: ArticleLinkIssueCode
  href: string
  message_fa: string
  severity: 'error' | 'warning'
  suggestedHref?: string
  occurrences?: number
}

export interface ArticleLinkValidationResult {
  blocked: boolean
  errors: ArticleLinkIssue[]
  warnings: ArticleLinkIssue[]
  checkedLinks: number
}

interface ClassifiedHref {
  kind:
    | 'same-site'
    | 'external'
    | 'unsafe'
    | 'fragment'
    | 'ignored-scheme'
    | 'malformed'
  url?: URL
}

const redirectBySource = new Map<string, PublicRedirect>()

function normalizePath(pathname: string): string {
  if (pathname.length <= 1) return '/'
  return pathname.replace(/\/+$/, '') || '/'
}

function buildRedirectIndex(redirects: PublicRedirect[]): Map<string, PublicRedirect> {
  // Rebuild per call: redirect configuration is tiny and immutable in practice.
  redirectBySource.clear()
  for (const entry of redirects) {
    redirectBySource.set(normalizePath(entry.source), entry)
  }
  return redirectBySource
}

function classifyHref(href: string, siteUrl: string, ownSlug?: string | null): ClassifiedHref {
  const trimmed = href.trim()
  if (!trimmed) return { kind: 'malformed' }
  if (trimmed.startsWith('#')) return { kind: 'fragment' }
  if (UNSAFE_HREF_RE.test(trimmed)) return { kind: 'unsafe' }
  if (IGNORED_SCHEME_RE.test(trimmed)) return { kind: 'ignored-scheme' }

  try {
    const baseUrl = articlePageUrl(siteUrl, ownSlug)
    const url = new URL(trimmed, baseUrl)
    if (!/^https?:$/i.test(url.protocol)) return { kind: 'ignored-scheme' }
    if (!SITE_HOSTS.has(url.hostname.toLowerCase())) return { kind: 'external' }
    return { kind: 'same-site', url }
  } catch {
    return { kind: 'malformed' }
  }
}

function extractArticleLinks(html: string): string[] {
  const hrefs: string[] = []
  sanitizeHtmlLib(html, {
    allowedTags: false,
    allowedAttributes: false,
    allowVulnerableTags: true,
    transformTags: {
      a: (tagName, attribs) => {
        hrefs.push(attribs.href || '')
        return { tagName, attribs }
      },
    },
  })
  return hrefs
}

function countAnchorHrefOccurrences(html: string): Map<string, number> {
  const counts = new Map<string, number>()
  for (const href of extractArticleLinks(html || '')) {
    counts.set(href, (counts.get(href) ?? 0) + 1)
  }
  return counts
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0
  if (!a.length) return b.length
  if (!b.length) return a.length
  const previous = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i += 1) {
    let best = previous[0]
    previous[0] = i
    for (let j = 1; j <= b.length; j += 1) {
      const before = previous[j]
      const substitutionCost = a[i - 1] === b[j - 1] ? 0 : 1
      previous[j] = Math.min(previous[j] + 1, previous[j - 1] + 1, best + substitutionCost)
      best = before
    }
  }
  return previous[b.length]
}

/** Conservative: only short edit distances on long enough slugs get suggestions. */
function suggestNearbyPublishedSlug(
  slug: string,
  publishedSlugs: Set<string>,
): string | null {
  if (slug.length < 12) return null
  let best: { slug: string; distance: number } | null = null
  for (const candidate of publishedSlugs) {
    if (candidate === slug) continue
    const distance = levenshtein(slug, candidate)
    if (distance === 0) continue
    if (distance > 2) continue
    if (!best || distance < best.distance) best = { slug: candidate, distance }
  }
  return best?.slug ?? null
}

function isKnownPublicPath(pathname: string): boolean {
  return KNOWN_PUBLIC_PATHS.has(normalizePath(pathname))
}

function classifyPath(pathname: string):
  | { kind: 'public' }
  | { kind: 'article'; slug: string }
  | { kind: 'unknown' } {
  const normalized = normalizePath(pathname)
  if (isKnownPublicPath(normalized)) return { kind: 'public' }
  const match = /^\/articles\/([^/]+)$/.exec(normalized)
  if (match) return { kind: 'article', slug: match[1] }
  return { kind: 'unknown' }
}

export function validateArticleLinks(
  input: ArticleLinkValidationInput,
): ArticleLinkValidationResult {
  const siteUrl = (input.siteUrl || DEFAULT_SITE_URL).replace(/\/+$/, '')
  const publishedSlugs = new Set(
    Array.from(input.catalog.published ?? [], (s) => String(s)),
  )
  const unpublishedSlugs = new Set(
    Array.from(input.catalog.unpublished ?? [], (s) => String(s)),
  )
  const redirectIndex = buildRedirectIndex(input.redirects ?? [])
  const ownSlug = input.ownSlug ? String(input.ownSlug) : null
  const isPublishing = input.nextStatus === 'published' || input.nextStatus === 'scheduled'
  const originalCounts = countAnchorHrefOccurrences(input.originalHtml || '')

  const hrefs = extractArticleLinks(input.html || '')
  const grouped = new Map<string, number>()
  for (const href of hrefs) {
    grouped.set(href, (grouped.get(href) ?? 0) + 1)
  }

  const errors: ArticleLinkIssue[] = []
  const warnings: ArticleLinkIssue[] = []

  const push = (issue: ArticleLinkIssue) => {
    if (issue.severity === 'error') errors.push(issue)
    else warnings.push(issue)
  }

  for (const [href, occurrences] of grouped.entries()) {
    const classified = classifyHref(href, siteUrl, ownSlug)

    if (classified.kind === 'malformed') {
      push({
        code: 'malformed-href',
        href,
        message_fa: `لینک داخلی نامعتبر: «${href}» — مقدار href قابل خواندن نیست.`,
        severity: 'warning',
        occurrences,
      })
      continue
    }
    if (classified.kind === 'unsafe') {
      push({
        code: 'unsafe-href',
        href,
        message_fa: `لینک ناامن شناسایی شد و در انتشار حذف می‌شود: «${href}».`,
        severity: 'warning',
        occurrences,
      })
      continue
    }
    if (classified.kind === 'external' || classified.kind === 'fragment' || classified.kind === 'ignored-scheme') {
      continue
    }

    const url = classified.url as URL
    const pathname = normalizePath(url.pathname)
    const redirectEntry = redirectIndex.get(pathname)

    if (redirectEntry) {
      const destinationPath = normalizePath(redirectEntry.destination)
      const destinationMatch = /^\/articles\/([^/]+)$/.exec(destinationPath)
      const destinationSlug = destinationMatch?.[1]
      const destinationValid = destinationSlug
        ? publishedSlugs.has(destinationSlug)
        : isKnownPublicPath(destinationPath)

      if (destinationValid) {
        push({
          code: 'redirect-link',
          href,
          message_fa: `لینک به آدرس تاریخی دارای ریدایرکت دائمی است: ${href}`,
          severity: 'warning',
          suggestedHref: `${siteUrl}${redirectEntry.destination}`,
          occurrences,
        })
      } else {
        // An invalid redirect destination is an invalid internal destination:
        // apply the normal publication policy to the original href.
        const issue: ArticleLinkIssue = {
          code: 'invalid-redirect-destination',
          href,
          message_fa: `لینک به آدرس تاریخی نامعتبر است: ${href} — مقصد ریدایرکت دائمی معتبر نیست: ${redirectEntry.destination}`,
          severity: 'error',
          occurrences,
        }
        push(diffIssueForPublication(issue, input, originalCounts))
      }
      continue
    }

    const path = classifyPath(pathname)
    if (path.kind === 'public') continue

    if (path.kind === 'unknown') {
      const issue: ArticleLinkIssue = {
        code: 'unknown-route',
        href,
        message_fa: `مسیر داخلی شناخته‌شده نیست: ${href}`,
        severity: 'error',
        occurrences,
      }
      push(diffIssueForPublication(issue, input, originalCounts))
      continue
    }

    const slug = path.slug
    if (!isValidArticleSlug(slug)) {
      const issue: ArticleLinkIssue = {
        code: 'invalid-article',
        href,
        message_fa: `لینک داخلی نامعتبر: ${href} — slug مقاله معتبر نیست.`,
        severity: 'error',
        occurrences,
      }
      push(diffIssueForPublication(issue, input, originalCounts))
      continue
    }

    if (ownSlug && slug === ownSlug) {
      push({
        code: 'self-link',
        href,
        message_fa: `لینک به خود مقاله است: ${href} — حذف لینک و حفظ متن آن توصیه می‌شود.`,
        severity: 'warning',
        occurrences,
      })
      continue
    }

    if (publishedSlugs.has(slug)) continue

    if (unpublishedSlugs.has(slug)) {
      const issue: ArticleLinkIssue = {
        code: 'unpublished-article',
        href,
        message_fa: `لینک به مقاله منتشرنشده است: ${href} — انتشار مقاله پیش از انتشار مقصد مجاز نیست.`,
        severity: 'error',
        occurrences,
      }
      push(diffIssueForPublication(issue, input, originalCounts))
      continue
    }

    const suggestion = suggestNearbyPublishedSlug(slug, publishedSlugs)
    const issue: ArticleLinkIssue = {
      code: 'invalid-article',
      href,
      message_fa: `لینک داخلی نامعتبر: ${href} — مقاله منتشرشده‌ای با این آدرس وجود ندارد.`,
      severity: 'error',
      suggestedHref: suggestion ? `${siteUrl}/articles/${suggestion}` : undefined,
      occurrences,
    }
    push(diffIssueForPublication(issue, input, originalCounts))
  }

  if (!isPublishing) {
    // Draft and archive saves stay available: all detected problems are
    // advisory warnings, never blocking errors.
    for (const error of errors.splice(0)) {
      warnings.push({
        ...error,
        severity: 'warning',
        message_fa: `${error.message_fa} ذخیره پیشنویس مجاز است.`,
      })
    }
  }

  return {
    blocked: errors.length > 0,
    errors,
    warnings,
    checkedLinks: hrefs.length,
  }
}

/**
 * Existing published articles keep their unchanged defects as warnings; adding
 * another occurrence (or introducing a new one) blocks publication. A
 * draft-to-published transition is validated in full, so a defect that was
 * already present in the draft still blocks publication.
 */
function diffIssueForPublication(
  issue: ArticleLinkIssue,
  input: ArticleLinkValidationInput,
  originalCounts: Map<string, number>,
): ArticleLinkIssue {
  if (!isPublishingStatus(input.nextStatus)) return { ...issue, severity: 'warning' }
  if (!input.isExistingPublished || !input.originalHtml) return issue

  const oldCount = originalCounts.get(issue.href) ?? 0
  const newCount = issue.occurrences ?? 1

  if (newCount > oldCount) {
    if (oldCount === 0) return { ...issue, severity: 'error' }
    return {
      ...issue,
      code: 'increased-invalid-link',
      severity: 'error',
      message_fa: `تعداد لینک نامعتبر افزایش یافته است: ${issue.href} — تعداد قبلی ${oldCount}، تعداد جدید ${newCount}.`,
    }
  }

  return {
    ...issue,
    code: 'legacy-invalid-link',
    severity: 'warning',
    message_fa: `${issue.message_fa} این ایراد قبلاً در مقاله منتشرشده وجود داشته و بدون تغییر مانده است.`,
  }
}

function isPublishingStatus(status: string): boolean {
  return status === 'published' || status === 'scheduled'
}
