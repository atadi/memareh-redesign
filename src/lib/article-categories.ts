// Pure, isomorphic helpers for database-driven article categories
// (memareh.article_categories). Safe to import from client and server code.
//
// The cached server-side fetch lives in `article-categories.server.ts`
// (it pulls in `server-only` modules). Admin surfaces read the table with
// the browser client instead — RLS lets only admins mutate it.
//
// `all` remains a VIRTUAL application filter only — the schema forbids an
// `all` row (article_categories_id_not_virtual_all).

/** Virtual filter value meaning "every category" — never a database row. */
export const ALL_CATEGORY_VALUE = 'all'
export const ALL_CATEGORY_LABEL = 'همه مقالات'

/** Values of ?pageSize= — anything else falls back to the default. */
export const ARTICLE_PAGE_SIZES = [10, 20, 30] as const
export const DEFAULT_PAGE_SIZE = 10

export interface ArticleCategoryOption {
  id: string
  title: string
}

/** Record<categoryId, Persian display title> for card badges and labels. */
export function toCategoryTitleMap(
  categories: ArticleCategoryOption[],
): Record<string, string> {
  const map: Record<string, string> = {}
  for (const category of categories) {
    map[category.id] = category.title
  }
  return map
}

/**
 * Resolve the raw `?category=` value into a valid category id (or the
 * virtual 'all'). Unknown and malformed values collapse to 'all' so a bogus
 * filter never becomes a permanent, indexed empty listing.
 */
export function resolveCategoryFilter(
  raw: string | undefined,
  categories: ArticleCategoryOption[],
): string {
  if (!raw || raw === ALL_CATEGORY_VALUE) return ALL_CATEGORY_VALUE
  if (categories.some((category) => category.id === raw)) return raw
  return ALL_CATEGORY_VALUE
}

/**
 * Resolve the raw `?pageSize=` value. Only 10/20/30 are allowed; anything
 * else (including malformed and repeated params) falls back to the default.
 */
export function resolvePageSize(raw: string | string[] | undefined): number {
  const value = Array.isArray(raw) ? raw[0] : raw
  const parsed = Number(value)
  if (
    ARTICLE_PAGE_SIZES.includes(parsed as (typeof ARTICLE_PAGE_SIZES)[number])
  ) {
    return parsed
  }
  return DEFAULT_PAGE_SIZE
}

/**
 * Resolve the raw `?page=` value into a 1-based page number. Malformed,
 * zero, negative and non-integer values collapse to page 1. Values beyond
 * the last page are NOT clamped here — the caller decides how to render an
 * out-of-range page (empty state + noindex) instead of silently showing
 * another page's content.
 */
export function resolvePageNumber(raw: string | string[] | undefined): number {
  const value = Array.isArray(raw) ? raw[0] : raw
  const parsed = Number(value)
  if (Number.isSafeInteger(parsed) && parsed >= 1) return parsed
  return 1
}
