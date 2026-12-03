import Link from 'next/link'
import { ChevronFirst, ChevronLast, ChevronRight, ChevronLeft } from 'lucide-react'

interface PaginationNavProps {
  page: number
  totalPages: number
  /** 1-based index of the first result on this page. */
  firstItem: number
  /** 1-based index of the last result on this page. */
  lastItem: number
  total: number
  /** Builds a navigable href for a target page (state-preserving). */
  buildHref: (page: number) => string
}

/**
 * Server-rendered pagination with real <Link> elements (crawlable, works
 * without JavaScript, browser Back/Forward safe). State (category, search,
 * sort, page size) is preserved by the caller's href builder.
 */
export function PaginationNav({
  page,
  totalPages,
  firstItem,
  lastItem,
  total,
  buildHref,
}: PaginationNavProps) {
  if (totalPages <= 1) return null

  // Numbered window around the current page (max 5 numbers).
  const windowSize = 5
  let start = Math.max(1, page - Math.floor(windowSize / 2))
  const end = Math.min(totalPages, start + windowSize - 1)
  start = Math.max(1, end - windowSize + 1)
  const pages: number[] = []
  for (let i = start; i <= end; i++) pages.push(i)

  const isFirst = page <= 1
  const isLast = page >= totalPages

  const linkClasses =
    'inline-flex items-center justify-center min-w-10 h-10 px-3 rounded-lg text-sm font-medium transition-colors'
  const enabled = 'bg-white text-gray-700 hover:bg-blue-50 hover:text-blue-700 border border-gray-200'
  const disabled = 'text-gray-300 cursor-not-allowed border border-gray-100'
  const current = 'bg-blue-600 text-white'

  return (
    <nav aria-label="صفحه‌بندی مقالات" className="mt-10 flex flex-col items-center gap-4">
      <p className="text-sm text-gray-500">
        نمایش {toPersianRange(firstItem)} تا {toPersianRange(lastItem)} از {toPersianRange(total)} مقاله
      </p>

      <div className="flex items-center gap-2 flex-wrap justify-center">
        {isFirst ? (
          <span aria-disabled="true" className={`${linkClasses} ${disabled}`}>
            <ChevronFirst className="w-4 h-4" aria-hidden="true" />
            اولین
          </span>
        ) : (
          <Link href={buildHref(1)} className={`${linkClasses} ${enabled}`} aria-label="اولین صفحه">
            <ChevronFirst className="w-4 h-4" aria-hidden="true" />
            اولین
          </Link>
        )}

        {isFirst ? (
          <span aria-disabled="true" className={`${linkClasses} ${disabled}`}>
            <ChevronRight className="w-4 h-4" aria-hidden="true" />
            قبلی
          </span>
        ) : (
          <Link
            href={buildHref(page - 1)}
            className={`${linkClasses} ${enabled}`}
            aria-label="صفحه قبلی"
          >
            <ChevronRight className="w-4 h-4" aria-hidden="true" />
            قبلی
          </Link>
        )}

        {pages.map((p) =>
          p === page ? (
            <span key={p} aria-current="page" className={`${linkClasses} ${current}`}>
              {p.toLocaleString('fa-IR')}
            </span>
          ) : (
            <Link key={p} href={buildHref(p)} className={`${linkClasses} ${enabled}`}>
              {p.toLocaleString('fa-IR')}
            </Link>
          ),
        )}

        {isLast ? (
          <span aria-disabled="true" className={`${linkClasses} ${disabled}`}>
            بعدی
            <ChevronLeft className="w-4 h-4" aria-hidden="true" />
          </span>
        ) : (
          <Link
            href={buildHref(page + 1)}
            className={`${linkClasses} ${enabled}`}
            aria-label="صفحه بعدی"
          >
            بعدی
            <ChevronLeft className="w-4 h-4" aria-hidden="true" />
          </Link>
        )}

        {isLast ? (
          <span aria-disabled="true" className={`${linkClasses} ${disabled}`}>
            آخرین
            <ChevronLast className="w-4 h-4" aria-hidden="true" />
          </span>
        ) : (
          <Link href={buildHref(totalPages)} className={`${linkClasses} ${enabled}`} aria-label="آخرین صفحه">
            آخرین
            <ChevronLast className="w-4 h-4" aria-hidden="true" />
          </Link>
        )}
      </div>
    </nav>
  )
}

/** Persian digits without separators for ranges (۱ تا ۱۰). */
function toPersianRange(value: number): string {
  return value.toLocaleString('fa-IR')
}
