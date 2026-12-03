import type { Metadata } from 'next'
import { unstable_cache } from 'next/cache'
import { createPublicClient } from '@/lib/supabase/server-public'
import { ArticleCard } from '@/components/articles/ArticleCard'
import { FeaturedArticleCard } from '@/components/articles/FeaturedArticleCard'
import { ArticleFilterBar } from '@/components/articles/ArticleFilterBar'
import { PaginationNav } from '@/components/articles/PaginationNav'
import { BookOpen } from 'lucide-react'
import { getSiteUrl } from '@/lib/config'
import { buildArticlesIndexMetadata } from '@/lib/seo'
import { CARD_FIELDS, type ArticleCardRow } from '@/lib/article-card'
import {
  ALL_CATEGORY_LABEL,
  ALL_CATEGORY_VALUE,
  toCategoryTitleMap,
  resolveCategoryFilter,
  resolvePageNumber,
  resolvePageSize,
  type ArticleCategoryOption,
} from '@/lib/article-categories'
import { getCachedArticleCategories } from '@/lib/article-categories.server'
import {
  normalizeSearchQuery,
  articleMatchesQuery,
} from '@/lib/article-search'
import {
  computeListingPage,
  resolveListingSort,
  buildArticlesListHref,
} from '@/lib/article-listing'

export const revalidate = 300

interface PageProps {
  searchParams: Promise<{
    category?: string
    q?: string
    sort?: string
    page?: string
    pageSize?: string
  }>
}

/**
 * Cached card fetch, keyed by the active filter combination.
 *
 * The page stays dynamic (it reads searchParams for filtering), so this cache
 * is what keeps cold renders off the database: each distinct
 * category+sort combination is fetched at most once per revalidation window
 * and is purged together with the listing by the admin invalidation action.
 */
const getCachedArticleCards = unstable_cache(
  async (category: string, sort: string): Promise<ArticleCardRow[]> => {
    const supabase = createPublicClient()
    let query = supabase
      .from('articles')
      .select(CARD_FIELDS)
      .eq('status', 'published')

    if (category !== ALL_CATEGORY_VALUE) {
      query = query.eq('category', category)
    }

    if (sort === 'popular') {
      // Deterministic tie-breaker: equal view counts order by publish date.
      query = query
        .order('view_count', { ascending: false })
        .order('published_at', { ascending: false })
    } else {
      query = query.order('published_at', { ascending: false })
    }

    const { data, error } = await query
    if (error) throw new Error(error.message)
    return (data ?? []) as unknown as ArticleCardRow[]
  },
  // keyParts: the filter combination is the only variable input. Search text
  // and page numbers stay OUT of the cache keys (in-memory filtering).
  ['article-cards'],
  { revalidate: 300, tags: ['articles-list'] },
)

interface ListingModel {
  categories: ArticleCategoryOption[]
  categoryTitles: Record<string, string>
  activeCategory: string
  activeSort: string
  searchQuery: string
  listing: ReturnType<typeof computeListingPage>
  error: { message: string } | null
}

/**
 * Shared model for the listing page and its metadata (both need the total
 * result count; the card dataset is cached so the second call is free).
 */
async function getListingModel(
  searchParams: Awaited<PageProps['searchParams']>,
): Promise<ListingModel> {
  const categories = await getCachedArticleCategories()
  const categoryTitles = toCategoryTitleMap(categories)
  const activeCategory = resolveCategoryFilter(searchParams.category, categories)
  const activeSort = resolveListingSort(searchParams.sort)
  // Normalized in memory (trim, fold Arabic/Persian variants, cap length);
  // empty means "no search" and behaves exactly like the plain listing.
  const searchQuery = normalizeSearchQuery(searchParams.q)
  const page = resolvePageNumber(searchParams.page)
  const pageSize = resolvePageSize(searchParams.pageSize)

  let allCards: ArticleCardRow[] = []
  let error: { message: string } | null = null
  try {
    allCards = await getCachedArticleCards(activeCategory, activeSort)
  } catch (e) {
    error = { message: e instanceof Error ? e.message : 'خطای غیرمنتظره' }
  }

  // In-memory filter over the SAME cached lightweight card dataset —
  // no per-term database query and no unbounded cache keys.
  const filtered = searchQuery
    ? allCards.filter((article) => articleMatchesQuery(article, searchQuery))
    : allCards

  const listing = computeListingPage({ filtered, page, pageSize, sort: activeSort })

  return {
    categories,
    categoryTitles,
    activeCategory,
    activeSort,
    searchQuery,
    listing,
    error,
  }
}

export async function generateMetadata({ searchParams }: PageProps): Promise<Metadata> {
  const params = await searchParams
  const model = await getListingModel(params)
  return buildArticlesIndexMetadata(getSiteUrl(), {
    category: params.category,
    sort: params.sort,
    q: params.q,
    page: model.listing.page,
    pageSize: model.listing.pageSize,
    outOfRange: model.listing.outOfRange,
  })
}

export default async function ArticlesPage({ searchParams }: PageProps) {
  const params = await searchParams
  const {
    categories,
    categoryTitles,
    activeCategory,
    activeSort,
    searchQuery,
    listing,
    error,
  } = await getListingModel(params)

  const { pageArticles, featured, total, totalPages, page, pageSize, firstItem, lastItem, outOfRange } =
    listing

  const activeCategoryTitle =
    activeCategory === ALL_CATEGORY_VALUE
      ? ALL_CATEGORY_LABEL
      : (categoryTitles[activeCategory] ?? activeCategory)

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="container mx-auto px-4 py-8">
        {error && (
          <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded mb-6">
            <strong>خطا:</strong> {error.message}
          </div>
        )}

        {/* Heading + responsive filter area */}
        <header className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900 mb-1">
            {searchQuery ? 'نتایج جستجو' : 'مقالات برقکاری'}
          </h1>
          <p className="text-gray-600">
            {searchQuery
              ? total > 0
                ? `${toPersianDigits(total)} مقاله برای جستجوی «${searchQuery}» در ${activeCategoryTitle} پیدا شد`
                : `مقاله‌ای مطابق جستجوی شما در ${activeCategoryTitle} پیدا نشد.`
              : `${toPersianDigits(total)} مقاله در ${activeCategoryTitle}`}
          </p>
        </header>

        <ArticleFilterBar
          categories={categories}
          activeCategory={activeCategory}
          activeSort={activeSort}
          searchQuery={searchQuery}
          pageSize={pageSize}
        />

        {/* Empty states: no matches at all, or an out-of-range ?page= */}
        {total === 0 ? (
          <div className="text-center py-12 bg-white rounded-xl">
            <BookOpen className="w-16 h-16 text-gray-300 mx-auto mb-4" />
            <p className="text-gray-500">
              {searchQuery ? 'مقاله‌ای مطابق جستجوی شما پیدا نشد.' : 'مقاله‌ای یافت نشد'}
            </p>
            {searchQuery && (
              <a
                href={buildArticlesListHref({ category: activeCategory, sort: activeSort })}
                className="inline-block mt-3 text-blue-600 hover:underline"
              >
                حذف عبارت جستجو و مشاهده همه مقالات
              </a>
            )}
          </div>
        ) : outOfRange ? (
          <div className="text-center py-12 bg-white rounded-xl">
            <BookOpen className="w-16 h-16 text-gray-300 mx-auto mb-4" />
            <p className="text-gray-500">صفحه مورد نظر پیدا نشد.</p>
            <a
              href={buildArticlesListHref({
                category: activeCategory,
                sort: activeSort,
                q: searchQuery,
                pageSize,
              })}
              className="inline-block mt-3 text-blue-600 hover:underline"
            >
              بازگشت به صفحه اول
            </a>
          </div>
        ) : (
          <>
            {/* Featured article — page one only, counted toward the page size */}
            {page === 1 && featured && (
              <FeaturedArticleCard article={featured} categoryTitle={categoryTitles[featured.category]} priority />
            )}

            {/* Regular cards — 3 columns desktop / 2 tablet / 1 mobile */}
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
              {pageArticles
                .filter((article) => !(page === 1 && featured && article.id === featured.id))
                .map((article) => (
                  <ArticleCard
                    key={article.id}
                    article={article}
                    categoryTitle={categoryTitles[article.category]}
                  />
                ))}
              {pageArticles.length === 0 && (
                <div className="md:col-span-2 lg:col-span-3 text-center py-12 bg-white rounded-xl">
                  <BookOpen className="w-16 h-16 text-gray-300 mx-auto mb-4" />
                  <p className="text-gray-500">مقاله‌ای در این صفحه یافت نشد</p>
                </div>
              )}
            </div>

            {/* Result range + crawlable pagination */}
            {totalPages > 1 && (
              <PaginationNav
                page={page}
                totalPages={totalPages}
                firstItem={firstItem}
                lastItem={lastItem}
                total={total}
                buildHref={(targetPage) =>
                  buildArticlesListHref({
                    category: activeCategory,
                    sort: activeSort,
                    q: searchQuery,
                    pageSize,
                    page: targetPage,
                  })
                }
              />
            )}
          </>
        )}
      </div>
    </div>
  )
}

/** Persian digit rendering for counts (۵۸ instead of 58). */
function toPersianDigits(value: number): string {
  return value.toLocaleString('fa-IR')
}
