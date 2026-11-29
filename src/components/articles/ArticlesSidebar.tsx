'use client'

import { useEffect, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import {
  BookOpen,
  Shield,
  Wrench,
  Lightbulb,
  Cpu,
  Settings,
  Search,
  Filter,
  X,
} from 'lucide-react'

const categories = [
  { value: 'all', label: 'همه مقالات', icon: BookOpen },
  { value: 'safety_tips', label: 'نکات ایمنی', icon: Shield },
  { value: 'diy_guide', label: 'آموزش تعمیرات', icon: Wrench },
  { value: 'energy_saving', label: 'صرفه‌جویی انرژی', icon: Lightbulb },
  { value: 'new_tech', label: 'تکنولوژی جدید', icon: Cpu },
  { value: 'maintenance', label: 'نگهداری', icon: Settings },
  { value: 'troubleshooting', label: 'عیب‌یابی', icon: Search },
]

export function ArticlesSidebar() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const currentCategory = searchParams.get('category') || 'all'
  const currentSort = searchParams.get('sort') || 'newest'
  const currentQuery = searchParams.get('q') || ''

  // Keep the input in sync with URL changes (browser Back/Forward included).
  const [query, setQuery] = useState(currentQuery)
  useEffect(() => {
    setQuery(currentQuery)
  }, [currentQuery])

  const navigate = (params: { category?: string; sort?: string; q?: string | null }) => {
    const sp = new URLSearchParams()
    const cat = params.category ?? currentCategory
    const sort = params.sort ?? currentSort
    // Search is preserved across category/sort changes unless explicitly
    // cleared (q === null).
    const q = params.q === null ? '' : (params.q ?? currentQuery)
    if (cat && cat !== 'all') sp.set('category', cat)
    if (sort && sort !== 'newest') sp.set('sort', sort)
    if (q && q.trim()) sp.set('q', q.trim())
    const qs = sp.toString()
    router.push(qs ? `/articles?${qs}` : '/articles')
  }

  const clearSearch = () => {
    setQuery('')
    navigate({ q: null })
  }

  return (
    <aside className="lg:w-1/4">
      <div className="bg-white rounded-xl shadow-lg p-6 sticky top-[60px]">
        {/* --- Search (submitted on Enter or button — no per-keystroke nav) --- */}
        <form
          role="search"
          onSubmit={(event) => {
            event.preventDefault()
            navigate({ q: query })
          }}
          className="mb-6"
        >
          <label htmlFor="article-search" className="block text-sm font-medium mb-2">
            جستجو در مقالات
          </label>
          <div className="relative">
            <input
              id="article-search"
              name="q"
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="جستجو در مقالات..."
              maxLength={100}
              className="w-full pl-10 pr-10 py-2 border rounded-lg text-sm"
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
        </form>

        <h2 className="text-xl font-bold mb-4 flex items-center gap-2">
          <Filter className="w-5 h-5" />
          دسته‌بندی‌ها
        </h2>

        <div className="space-y-2">
          {categories.map((cat) => {
            const Icon = cat.icon
            return (
              <button
                key={cat.value}
                onClick={() => navigate({ category: cat.value })}
                className={`w-full text-right px-4 py-3 rounded-lg transition-all flex items-center gap-3 ${
                  currentCategory === cat.value
                    ? 'bg-blue-100 text-blue-700 font-bold'
                    : 'hover:bg-gray-100'
                }`}
              >
                <Icon className="w-5 h-5" />
                {cat.label}
              </button>
            )
          })}
        </div>

        <div className="mt-8 pt-6 border-t">
          <h3 className="font-bold mb-3">مرتب‌ سازی</h3>
          <select
            value={currentSort}
            onChange={(e) => navigate({ sort: e.target.value })}
            className="w-full px-4 py-2 border rounded-lg"
          >
            <option value="newest">جدیدترین</option>
            <option value="popular">پربازدیدترین</option>
            <option value="rating">بالاترین امتیاز</option>
          </select>
        </div>
      </div>
    </aside>
  )
}
