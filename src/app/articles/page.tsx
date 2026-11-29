import type { Metadata } from 'next'
import { unstable_cache } from 'next/cache'
import { createPublicClient } from '@/lib/supabase/server-public'
import { ArticleCard } from '@/components/articles/ArticleCard'
import { ArticlesSidebar } from '@/components/articles/ArticlesSidebar'
import { BookOpen } from 'lucide-react'
import { getSiteUrl } from '@/lib/config'
import { buildArticlesIndexMetadata } from '@/lib/seo'
import {
  normalizeSearchQuery,
  articleMatchesQuery,
} from '@/lib/article-search'

export const revalidate = 300

interface PageProps {
  searchParams: Promise<{ category?: string; sort?: string; q?: string }>
}

/**
 * Card fields only. The listing must never download article `content` or
 * `custom_css` — a `select('*')` here shipped every article body to the
 * client inside the RSC payload (~5.4 MB of HTML measured in Production).
 */
export interface ArticleCardRow {
  id: string
  title: string
  slug: string
  excerpt: string
  featured_image: string | null
  category: string
  view_count: number
  reading_time: number | null
  published_at: string
  author_name: string | null
}

const CARD_FIELDS =
  'id, title, slug, excerpt, featured_image, category, view_count, reading_time, published_at, author_name'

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

    if (category !== 'all') {
      query = query.eq('category', category)
    }

    if (sort === 'popular') {
      query = query.order('view_count', { ascending: false })
    } else {
      query = query.order('published_at', { ascending: false })
    }

    const { data, error } = await query
    if (error) throw new Error(error.message)
    return (data ?? []) as unknown as ArticleCardRow[]
  },
  // keyParts: the filter combination is the only variable input.
  ['article-cards'],
  { revalidate: 300, tags: ['articles-list'] },
)

export async function generateMetadata({ searchParams }: PageProps): Promise<Metadata> {
  const { category, sort, q } = await searchParams
  return buildArticlesIndexMetadata(getSiteUrl(), { category, sort, q })
}

export default async function ArticlesPage({ searchParams }: PageProps) {
  const { category, sort, q: rawQuery } = await searchParams
  const activeCategory = category && category !== 'all' ? category : 'all'
  const activeSort = sort === 'popular' ? 'popular' : 'newest'
  // Normalized in memory (trim, fold Arabic/Persian variants, cap length);
  // empty means "no search" and behaves exactly like the plain listing.
  const searchQuery = normalizeSearchQuery(rawQuery)

  let allCards: ArticleCardRow[] = []
  let error: { message: string } | null = null
  try {
    allCards = await getCachedArticleCards(activeCategory, activeSort)
  } catch (e) {
    error = { message: e instanceof Error ? e.message : 'خطای غیرمنتظره' }
  }

  // In-memory filter over the SAME cached lightweight card dataset —
  // no per-term database query and no unbounded cache keys.
  const articles = searchQuery
    ? allCards.filter((article) => articleMatchesQuery(article, searchQuery))
    : allCards

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="container mx-auto px-4 py-8">
        {error && (
          <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded mb-6">
            <strong>خطا:</strong> {error.message}
          </div>
        )}

        <div className="flex flex-col lg:flex-row gap-8">
          <ArticlesSidebar />

          <main className="lg:w-3/4">
            {searchQuery ? (
              <div className="mb-6">
                <h1 className="text-3xl font-bold text-gray-900 mb-2">نتایج جستجو</h1>
                <p className="text-gray-600">
                  {articles.length > 0
                    ? `${articles.length} مقاله برای جستجوی «${searchQuery}» پیدا شد`
                    : 'مقاله‌ای مطابق جستجوی شما پیدا نشد.'}
                </p>
                {articles.length === 0 && (
                  <a
                    href={clearSearchHref(activeCategory, activeSort)}
                    className="inline-block mt-3 text-blue-600 hover:underline"
                  >
                    حذف عبارت جستجو و مشاهده همه مقالات
                  </a>
                )}
              </div>
            ) : (
              <h1 className="text-3xl font-bold text-gray-900 mb-6">مقالات برقکاری</h1>
            )}
            {articles && articles.length > 0 ? (
              <div className="grid md:grid-cols-2 gap-6">
                {articles.map((article) => (
                  <ArticleCard key={article.id} article={article} />
                ))}
              </div>
            ) : !searchQuery ? (
              <div className="text-center py-12 bg-white rounded-xl">
                <BookOpen className="w-16 h-16 text-gray-300 mx-auto mb-4" />
                <p className="text-gray-500">مقاله‌ای یافت نشد</p>
              </div>
            ) : null}
          </main>
        </div>
      </div>
    </div>
  )
}

/** URL that clears the search while keeping category and sorting. */
function clearSearchHref(category: string, sort: string): string {
  const sp = new URLSearchParams()
  if (category !== 'all') sp.set('category', category)
  if (sort !== 'newest') sp.set('sort', sort)
  const qs = sp.toString()
  return qs ? `/articles?${qs}` : '/articles'
}
