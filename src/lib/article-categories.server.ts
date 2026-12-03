// Server-side cached fetch for database-driven article categories.
// Split from `article-categories.ts` (pure helpers) because the cache layer
// pulls in `server-only` modules.
//
// Caching follows the same model as the public listing cards: the category
// list is fetched once per revalidation window and purged together with the
// listing by the admin invalidation action (`revalidateArticleCategories`).

import 'server-only'
import { unstable_cache } from 'next/cache'
import { createPublicClient } from '@/lib/supabase/server-public'
import type { ArticleCategoryOption } from '@/lib/article-categories'

/**
 * Cached category options ordered by display_order (then id as a stable
 * tie-breaker). Throws on database failure — the listing page owns its
 * error handling.
 */
export const getCachedArticleCategories = unstable_cache(
  async (): Promise<ArticleCategoryOption[]> => {
    const supabase = createPublicClient()
    const { data, error } = await supabase
      .from('article_categories')
      .select('id, title')
      .order('display_order', { ascending: true })
      .order('id', { ascending: true })
    if (error) throw new Error(error.message)
    return (data ?? []) as ArticleCategoryOption[]
  },
  // keyParts: no variable input — one shared cache entry.
  ['article-categories'],
  { revalidate: 300, tags: ['article-categories'] },
)
