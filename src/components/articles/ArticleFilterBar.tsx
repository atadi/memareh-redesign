'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Search, X, LayoutList } from 'lucide-react'
import {
  ALL_CATEGORY_VALUE,
  ALL_CATEGORY_LABEL,
  ARTICLE_PAGE_SIZES,
  type ArticleCategoryOption,
} from '@/lib/article-categories'
import { buildArticlesListHref } from '@/lib/article-listing'

interface ArticleFilterBarProps {
  /** Database-driven categories, ordered by display_order. */
  categories: ArticleCategoryOption[]
  activeCategory: string
  activeSort: string
  searchQuery: string
  pageSize: number
}

/**
 * Responsive filter area above the article grid: database-driven category
 * filter (with the virtual همه مقالات option), sort and page size selects,
 * and the article search. Changing category, search, sort or page size
 * resets pagination to page one (the href builder simply omits ?page=).
 */
export function ArticleFilterBar({
  categories,
  activeCategory,
  activeSort,
  searchQuery,
  pageSize,
}: ArticleFilterBarProps) {
  const router = useRouter()

  // Keep the input in sync with URL changes (browser Back/Forward included).
  const [query, setQuery] = useState(searchQuery)
  useEffect(() => {
    setQuery(searchQuery)
  }, [searchQuery])

  const navigate = (overrides: {
    category?: string
    sort?: string
    pageSize?: number
  }) => {
    // Search is preserved across category/sort/size changes.
    const href = buildArticlesListHref({
      category: overrides.category ?? activeCategory,
      sort: overrides.sort ?? activeSort,
      q: query,
      pageSize: overrides.pageSize ?? pageSize,
      page: 1, // any filter change resets pagination
    })
    router.push(href, { scroll: false })
  }

  const clearSearch = () => {
    setQuery('')
    router.push(
      buildArticlesListHref({
        category: activeCategory,
        sort: activeSort,
        q: '',
        pageSize,
        page: 1,
      }),
      { scroll: false },
    )
  }

  const chipClasses = (active: boolean) =>
    `whitespace-nowrap px-4 py-2 rounded-full text-sm font-medium transition-colors ${
      active
        ? 'bg-blue-600 text-white shadow-sm'
        : 'bg-white text-gray-700 hover:bg-blue-50 hover:text-blue-700 border border-gray-200'
    }`

  return (
    <section aria-label="فیلتر مقالات" className="bg-white rounded-2xl shadow-sm p-4 sm:p-5 mb-8">
      {/* Search row (submitted on Enter or button — no per-keystroke nav) */}
      <form
        role="search"
        onSubmit={(event) => {
          event.preventDefault()
          navigate({})
        }}
        className="flex flex-col sm:flex-row gap-3 sm:items-center"
      >
        <label htmlFor="article-search" className="sr-only">
          جستجو در مقالات
        </label>
        <div className="relative flex-1">
          <input
            id="article-search"
            name="q"
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="جستجو در مقالات..."
            maxLength={100}
            className="w-full pl-10 pr-10 py-2.5 border rounded-xl text-sm bg-gray-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <button
            type="submit"
            aria-label="جستجو"
            className="absolute left-1 top-1/2 -translate-y-1/2 p-1.5 text-gray-500 hover:text-blue-600"
          >
            <Search className="w-4 h-4" />
          </button>
          {query && (
            <button
              type="button"
              onClick={clearSearch}
              aria-label="پاک کردن جستجو"
              className="absolute right-1 top-1/2 -translate-y-1/2 p-1.5 text-gray-400 hover:text-gray-700"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="flex gap-3">
          <label htmlFor="article-sort" className="sr-only">
            مرتب‌سازی
          </label>
          <select
            id="article-sort"
            value={activeSort}
            onChange={(e) => navigate({ sort: e.target.value })}
            className="px-3 py-2.5 border rounded-xl text-sm bg-gray-50"
          >
            <option value="newest">جدیدترین</option>
            <option value="popular">پربازدیدترین</option>
            <option value="rating">بالاترین امتیاز</option>
          </select>

          <label htmlFor="article-page-size" className="sr-only">
            تعداد در هر صفحه
          </label>
          <div className="relative">
            <LayoutList className="w-4 h-4 text-gray-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
            <select
              id="article-page-size"
              value={pageSize}
              onChange={(e) => navigate({ pageSize: Number(e.target.value) })}
              className="pl-3 pr-9 py-2.5 border rounded-xl text-sm bg-gray-50 appearance-none"
            >
              {ARTICLE_PAGE_SIZES.map((size) => (
                <option key={size} value={size}>
                  {size.toLocaleString('fa-IR')} در صفحه
                </option>
              ))}
            </select>
          </div>
        </div>
      </form>

      {/* Category chips — database-driven, display_order, همه مقالات first */}
      <div className="mt-4 pt-4 border-t border-gray-100">
        <div className="flex gap-2 overflow-x-auto pb-1" role="group" aria-label="دسته‌بندی‌ها">
          <button
            type="button"
            onClick={() => navigate({ category: ALL_CATEGORY_VALUE })}
            className={chipClasses(activeCategory === ALL_CATEGORY_VALUE)}
            aria-pressed={activeCategory === ALL_CATEGORY_VALUE}
          >
            {ALL_CATEGORY_LABEL}
          </button>
          {categories.map((category) => (
            <button
              key={category.id}
              type="button"
              onClick={() => navigate({ category: category.id })}
              className={chipClasses(activeCategory === category.id)}
              aria-pressed={activeCategory === category.id}
            >
              {category.title}
            </button>
          ))}
        </div>
      </div>
    </section>
  )
}
