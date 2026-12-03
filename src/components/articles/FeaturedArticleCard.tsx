import Link from 'next/link'
import Image from 'next/image'
import { Clock, Calendar, User, ArrowLeft } from 'lucide-react'
import { formatArticleDate } from '@/components/articles/ArticleCard'
import type { ArticleCardRow } from '@/lib/article-card'

interface FeaturedArticleCardProps {
  article: ArticleCardRow
  /** Persian display title of the article's category (database-driven). */
  categoryTitle?: string
  /** The featured card is the first image on the listing page. */
  priority?: boolean
}

/**
 * Large featured article at the top of the listing's first page.
 * Horizontal image/text composition on desktop, stacked on mobile.
 * Server component — no client JS.
 */
export function FeaturedArticleCard({
  article,
  categoryTitle,
  priority = false,
}: FeaturedArticleCardProps) {
  return (
    <article className="mb-8">
      <Link
        href={`/articles/${article.slug}`}
        className="group grid lg:grid-cols-2 bg-white rounded-2xl shadow-md hover:shadow-xl transition-all duration-300 overflow-hidden focus:outline-none focus:ring-2 focus:ring-blue-500"
      >
        {/* Image — right side on desktop (RTL), stacked on mobile */}
        <div className="relative aspect-[16/10] lg:aspect-auto lg:min-h-[360px] bg-gray-100 order-1">
          {article.featured_image && article.featured_image.startsWith('http') ? (
            <Image
              src={article.featured_image}
              alt={article.title}
              fill
              priority={priority}
              sizes="(max-width: 1024px) 100vw, 50vw"
              className="w-full h-full object-cover object-top group-hover:scale-[1.03] transition-transform duration-500"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-blue-50 to-blue-100">
              <svg
                className="w-24 h-24 text-blue-300"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={1.5}
                  d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253"
                />
              </svg>
            </div>
          )}
          {categoryTitle && (
            <span className="absolute top-4 right-4 px-3 py-1 rounded-full bg-blue-600 text-white text-xs font-medium shadow-sm">
              {categoryTitle}
            </span>
          )}
        </div>

        {/* Text composition */}
        <div className="p-6 lg:p-10 flex flex-col justify-center order-2">
          <h2 className="text-xl lg:text-2xl font-bold text-gray-900 mb-3 line-clamp-2 group-hover:text-blue-600 transition-colors">
            {article.title}
          </h2>
          <p className="text-gray-600 leading-7 line-clamp-3 mb-5">
            {article.excerpt}
          </p>

          <div className="flex flex-wrap items-center gap-4 text-xs text-gray-500 mb-5">
            <div className="flex items-center gap-1.5">
              <User className="w-3.5 h-3.5" />
              <span>{article.author_name || 'ناشناس'}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5" />
              <time dateTime={article.published_at}>
                {formatArticleDate(article.published_at)}
              </time>
            </div>
            {article.reading_time && (
              <div className="flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5" />
                <span>{article.reading_time} دقیقه مطالعه</span>
              </div>
            )}
          </div>

          <div className="inline-flex items-center gap-2 text-blue-600 text-sm font-medium">
            مطالعه بیشتر
            <ArrowLeft className="w-4 h-4 group-hover:-translate-x-1 transition-transform" />
          </div>
        </div>
      </Link>
    </article>
  )
}
