// Pure article-search helpers for the public listing.
//
// The listing page reuses its cached lightweight card dataset and filters it
// in memory — no per-term database query and no unbounded cache keys.

export const MAX_SEARCH_QUERY_LENGTH = 100

/**
 * Normalize a raw search query for matching:
 * - trim whitespace
 * - cap length (long input is truncated, not rejected)
 * - lowercase (no-op for Persian, meaningful for Latin slugs)
 * - fold common Arabic/Persian character variants so users typing Arabic
 *   keyboard variants (ي/ی، ك/ک) still match Persian content
 */
export function normalizeSearchQuery(raw: string | null | undefined): string {
  if (typeof raw !== 'string') return ''
  const trimmed = raw.trim().slice(0, MAX_SEARCH_QUERY_LENGTH)
  return trimmed
    .replace(/ي/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/ى/g, 'ی')
    .toLocaleLowerCase()
}

/** Fold the same variants on searchable content (title/excerpt/slug). */
export function normalizeSearchableText(text: string | null | undefined): string {
  if (typeof text !== 'string') return ''
  return text
    .replace(/ي/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/ى/g, 'ی')
    .toLocaleLowerCase()
}

export interface SearchableArticle {
  title: string
  excerpt: string | null
  slug: string | null
}

/**
 * True when the article matches the already-normalized query across
 * title, excerpt and slug.
 */
export function articleMatchesQuery(
  article: SearchableArticle,
  normalizedQuery: string,
): boolean {
  if (!normalizedQuery) return true
  return (
    normalizeSearchableText(article.title).includes(normalizedQuery) ||
    normalizeSearchableText(article.excerpt).includes(normalizedQuery) ||
    normalizeSearchableText(article.slug).includes(normalizedQuery)
  )
}
