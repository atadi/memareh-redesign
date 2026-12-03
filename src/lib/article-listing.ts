// Pure pipeline for the public /articles listing:
// filter → featured selection → sorting → pagination.
//
// Runs over the cached lightweight card dataset (never article content or
// custom_css) so rendering a page never downloads article HTML.
//
// Featured contract (Phase 6):
// - The featured article is the LATEST published article matching the active
//   category and search filters — regardless of the selected sort.
// - It appears only on page one, counts toward the page size, and never
//   appears again in the grid or on later pages.
// - The selected sort applies to the REMAINING articles.

import type { ArticleCardRow } from '@/lib/article-card'

export type ListingSort = 'newest' | 'popular' | 'rating'

/** Sorts accepted from the URL; anything else falls back to 'newest'. */
export function resolveListingSort(raw: string | undefined): ListingSort {
  return raw === 'popular' || raw === 'rating' ? raw : 'newest'
}

/** The 'rating' sort is kept for URL compatibility but has no data source yet. */
export const UNSUPPORTED_LISTING_SORTS: ListingSort[] = ['rating']

export interface ListingPageModel {
  /** All published articles matching category + search (featured included). */
  filtered: ArticleCardRow[]
  /** The latest matching article (null when nothing matches). */
  featured: ArticleCardRow | null
  /** Articles of the requested page (featured included on page one). */
  pageArticles: ArticleCardRow[]
  total: number
  totalPages: number
  page: number
  pageSize: number
  /** 1-based index of the first item on this page (within `filtered`). */
  firstItem: number
  /** 1-based index of the last item on this page (within `filtered`). */
  lastItem: number
  /** ?page= beyond the last page — render the empty state, never a page copy. */
  outOfRange: boolean
}

/** Deterministic popular-sort order: views desc, then published_at desc, then id. */
function byPopularity(a: ArticleCardRow, b: ArticleCardRow): number {
  const views = (b.view_count || 0) - (a.view_count || 0)
  if (views !== 0) return views
  const dates = new Date(b.published_at).getTime() - new Date(a.published_at).getTime()
  if (dates !== 0) return dates
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0
}

/** Deterministic newest-sort order: published_at desc, then id. */
function byNewest(a: ArticleCardRow, b: ArticleCardRow): number {
  const dates = new Date(b.published_at).getTime() - new Date(a.published_at).getTime()
  if (dates !== 0) return dates
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0
}

export function computeListingPage(options: {
  filtered: ArticleCardRow[]
  page: number
  pageSize: number
  sort: ListingSort
}): ListingPageModel {
  const { page, pageSize, sort } = options
  const filtered = options.filtered

  // Featured = the latest matching article (independent of the active sort).
  const featured =
    filtered.length > 0
      ? filtered.reduce((latest, current) =>
          new Date(current.published_at).getTime() >
          new Date(latest.published_at).getTime()
            ? current
            : latest,
        )
      : null

  const remaining = featured
    ? filtered.filter((article) => article.id !== featured.id)
    : filtered

  // The selected sort applies to the remaining articles only.
  const sorted =
    sort === 'popular'
      ? [...remaining].sort(byPopularity)
      : sort === 'newest'
        ? [...remaining].sort(byNewest)
        : // rating is not supported yet: newest ordering, reported as such.
          [...remaining].sort(byNewest)

  const total = filtered.length
  const totalPages = total > 0 ? Math.ceil(total / pageSize) : 0
  const outOfRange = totalPages === 0 ? page > 1 : page > totalPages

  let pageArticles: ArticleCardRow[]
  if (outOfRange) {
    pageArticles = []
  } else if (page === 1) {
    // Page one: featured + (pageSize - 1) cards — featured counts toward size.
    const cards = sorted.slice(0, Math.max(0, pageSize - 1))
    pageArticles = featured ? [featured, ...cards] : cards
  } else {
    // Page N (N>1) continues the remaining list; page one already consumed
    // pageSize - 1 remaining items, so the offset shifts by one.
    const offset = (page - 1) * pageSize - 1
    pageArticles = sorted.slice(offset, offset + pageSize)
  }

  const firstItem = pageArticles.length > 0 ? (page - 1) * pageSize + 1 : 0
  const lastItem = pageArticles.length > 0 ? (page - 1) * pageSize + pageArticles.length : 0

  return {
    filtered,
    featured,
    pageArticles,
    total,
    totalPages,
    page,
    pageSize,
    firstItem,
    lastItem,
    outOfRange,
  }
}

/**
 * Canonical listing URL for a filter combination. Omits default values so
 * page one and the plain listing keep their clean URLs.
 */
export function buildArticlesListHref(params: {
  category?: string
  sort?: string
  q?: string | null
  pageSize?: number
  page?: number
}): string {
  const sp = new URLSearchParams()
  if (params.category && params.category !== 'all') sp.set('category', params.category)
  if (params.sort && params.sort !== 'newest') sp.set('sort', params.sort)
  if (params.q && params.q.trim()) sp.set('q', params.q.trim())
  if (params.pageSize && params.pageSize !== 10) sp.set('pageSize', String(params.pageSize))
  if (params.page && params.page > 1) sp.set('page', String(params.page))
  const qs = sp.toString()
  return qs ? `/articles?${qs}` : '/articles'
}
