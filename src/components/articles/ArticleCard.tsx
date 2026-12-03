import Link from 'next/link'
import Image from 'next/image'
import { 
  Clock, 
  Eye, 
  MessageCircle, 
  Star,
  Calendar,
  User,
  ArrowLeft
} from 'lucide-react'

/**
 * Deterministic Persian date formatter for article cards.
 *
 * Used during SSR/SSG on /articles, the homepage, and article-detail related
 * lists. `timeZone: 'UTC'` is forced so the server (UTC) and the browser (local
 * tz, e.g. Asia/Tehran +3:30) render byte-identical text. This fixes a React
 * #418 hydration mismatch: without UTC, a timestamp near a UTC midnight
 * boundary produced a different Persian calendar date on the client.
 *
 * Determinism contract: output depends only on `iso`, never on the host
 * timezone or the current clock.
 */
export function formatArticleDate(iso: string): string {
  const date = new Date(iso)
  if (isNaN(date.getTime())) return 'تاریخ نامعتبر'
  const formatter = new Intl.DateTimeFormat('fa-IR', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC',
  })
  return formatter.format(date)
}

interface ArticleCardProps {
  article: {
    id: string
    title: string
    slug: string
    excerpt: string
    featured_image?: string | null
    category: string
    view_count: number
    reading_time?: number | null
    published_at: string
    author_name?: string | null
    averageRating?: number
    ratingCount?: number
    _count?: {
      comments: number
    }
  }
  /**
   * Persian display title from memareh.article_categories (database-driven).
   * Callers that have the category map pass it here; without it, the card
   * falls back to the legacy label map, then the raw identifier.
   */
  categoryTitle?: string
}

/** Fallback labels for the legacy (pre-dynamic) category identifiers. */
const LEGACY_CATEGORY_LABELS: { [key: string]: string } = {
  safety_tips: 'نکات ایمنی',
  diy_guide: 'آموزش تعمیرات',
  energy_saving: 'صرفه‌جویی انرژی',
  new_tech: 'تکنولوژی جدید',
  maintenance: 'نگهداری',
  troubleshooting: 'عیب‌یابی',
  regulations: 'قوانین و مقررات',
  case_studies: 'مطالعات موردی'
}

const LEGACY_CATEGORY_COLORS: { [key: string]: string } = {
  safety_tips: 'bg-red-100 text-red-700',
  diy_guide: 'bg-blue-100 text-blue-700',
  energy_saving: 'bg-green-100 text-green-700',
  new_tech: 'bg-purple-100 text-purple-700',
  maintenance: 'bg-yellow-100 text-yellow-700',
  troubleshooting: 'bg-orange-100 text-orange-700',
  regulations: 'bg-gray-100 text-gray-700',
  case_studies: 'bg-indigo-100 text-indigo-700'
}

export function ArticleCard({ article, categoryTitle }: ArticleCardProps) {
  const categoryLabel =
    categoryTitle || LEGACY_CATEGORY_LABELS[article.category] || article.category

  const getCategoryColor = (category: string) => {
    return LEGACY_CATEGORY_COLORS[category] || 'bg-gray-100 text-gray-700'
  }

  const formatDate = (dateString: string) => {
    if (!dateString) return 'تاریخ نامشخص'
    try {
      return formatArticleDate(dateString)
    } catch (error) {
      console.error('Date formatting error:', error)
      return 'تاریخ نامشخص'
    }
  }

  return (
    <article className="bg-white rounded-xl shadow-md hover:shadow-xl transition-all duration-300 overflow-hidden group">
      <Link href={`/articles/${article.slug}`}>
        {/* Image Section */}
        <div className="aspect-video relative overflow-hidden bg-gray-100">
          {article.featured_image && article.featured_image.startsWith('http') ? (
            <Image
              src={article.featured_image}
              alt={article.title}
              fill
              sizes="(max-width: 768px) 100vw, 384px"
              className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-500"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-blue-50 to-blue-100">
              <svg
                className="w-20 h-20 text-blue-300"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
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

          {/* Category Badge */}
          <div className="absolute top-3 right-3">
            <span className={`px-3 py-1 rounded-full text-xs font-medium ${getCategoryColor(article.category)}`}>
              {categoryLabel}
            </span>
          </div>

          {/* Overlay on Hover */}
          <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
        </div>

        {/* Content Section */}
        <div className="p-5">
          <h3 className="text-lg font-bold mb-2 line-clamp-2 group-hover:text-blue-600 transition-colors">
            {article.title}
          </h3>
          
          <p className="text-gray-600 text-sm mb-4 line-clamp-3">
            {article.excerpt}
          </p>
          
          {/* Stats Row */}
          <div className="flex items-center gap-4 text-xs text-gray-500 mb-3">
            <div className="flex items-center gap-1">
              <Eye className="w-3.5 h-3.5" />
              <span>{article.view_count}</span>
            </div>
            
            {article.reading_time && (
              <div className="flex items-center gap-1">
                <Clock className="w-3.5 h-3.5" />
                <span>{article.reading_time} دقیقه</span>
              </div>
            )}
            
            {article._count?.comments !== undefined && (
              <div className="flex items-center gap-1">
                <MessageCircle className="w-3.5 h-3.5" />
                <span>{article._count.comments}</span>
              </div>
            )}
            
            {article.averageRating && article.averageRating > 0 && (
              <div className="flex items-center gap-1">
                <Star className="w-3.5 h-3.5 fill-yellow-400 text-yellow-400" />
                <span>{article.averageRating.toFixed(1)}</span>
                {article.ratingCount && (
                  <span className="text-gray-400">({article.ratingCount})</span>
                )}
              </div>
            )}
          </div>
          
          {/* Footer */}
          <div className="flex items-center justify-between pt-3 border-t">
            <div className="flex items-center gap-2">
              {(
                <div className="w-6 h-6 rounded-full bg-gray-200 flex items-center justify-center">
                  <User className="w-3 h-3 text-gray-500" />
                </div>
              )}
              <span className="text-xs text-gray-600">
                {article.author_name || 'ناشناس'}
              </span>
            </div>
            
            <div className="flex items-center gap-2">
              <Calendar className="w-3 h-3 text-gray-400" />
              <time className="text-xs text-gray-500">
                {formatDate(article.published_at)}
              </time>
            </div>
          </div>

          {/* Read More Link */}
          <div className="mt-3 text-blue-600 text-sm font-medium group-hover:gap-2 flex items-center transition-all">
            مطالعه بیشتر
            <ArrowLeft className="w-4 h-4 mr-1 group-hover:mr-2 transition-all" />
          </div>
        </div>
      </Link>
    </article>
  )
}