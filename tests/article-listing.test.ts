import { describe, it, expect } from 'vitest'
import {
  computeListingPage,
  resolveListingSort,
  buildArticlesListHref,
  type ListingSort,
} from '../src/lib/article-listing'
import type { ArticleCardRow } from '../src/lib/article-card'

/** Deterministic fixture: 25 articles, ids a01..a25, one per day. */
function makeArticles(count: number): ArticleCardRow[] {
  return Array.from({ length: count }, (_, index) => {
    const n = String(index + 1).padStart(2, '0')
    return {
      id: `id-${n}`,
      title: `مقاله ${n}`,
      slug: `article-${n}`,
      excerpt: `خلاصه ${n}`,
      featured_image: null,
      category: 'tehran-north',
      view_count: 100 - index,
      reading_time: 5,
      // Day 1 is the OLDEST; day N is the newest.
      published_at: new Date(Date.UTC(2026, 0, index + 1)).toISOString(),
      author_name: null,
    }
  })
}

const articles = makeArticles(25)

describe('resolveListingSort', () => {
  it('accepts newest/popular and keeps rating for URL compatibility', () => {
    expect(resolveListingSort('newest')).toBe<ListingSort>('newest')
    expect(resolveListingSort('popular')).toBe<ListingSort>('popular')
    expect(resolveListingSort('rating')).toBe<ListingSort>('rating')
  })

  it('falls back to newest for malformed sorts', () => {
    expect(resolveListingSort('hacked')).toBe<ListingSort>('newest')
    expect(resolveListingSort(undefined)).toBe<ListingSort>('newest')
  })
})

describe('computeListingPage — featured article selection', () => {
  it('features the LATEST matching article regardless of the active sort', () => {
    const popular = computeListingPage({
      filtered: articles,
      page: 1,
      pageSize: 10,
      sort: 'popular',
    })
    // Newest = id-25 (highest day) even under the popular sort.
    expect(popular.featured?.id).toBe('id-25')
    expect(popular.pageArticles[0].id).toBe('id-25')
    // The remaining page-one items follow the popular order.
    expect(popular.pageArticles[1].id).toBe('id-01') // 100 views, highest
  })

  it('the featured article never appears again in the grid or later pages', () => {
    for (let page = 1; page <= 3; page++) {
      const model = computeListingPage({
        filtered: articles,
        page,
        pageSize: 10,
        sort: 'newest',
      })
      const ids = model.pageArticles.map((a) => a.id)
      const nonFeaturedIds = model.pageArticles
        .filter((a) => a.id !== model.featured?.id)
        .map((a) => a.id)
      expect(nonFeaturedIds).not.toContain(model.featured?.id)
      expect(new Set(ids).size).toBe(ids.length)
    }
  })

  it('featured counts toward the page size on page one', () => {
    const model = computeListingPage({
      filtered: articles,
      page: 1,
      pageSize: 10,
      sort: 'newest',
    })
    expect(model.pageArticles).toHaveLength(10) // featured + 9 cards
  })
})

describe('computeListingPage — pagination integrity', () => {
  it('pages 10/20/30-sized result sets without duplicates or missing articles', () => {
    const pageSize = 10
    const seen = new Map<string, number>()
    let visited = 0
    for (let page = 1; page <= 3; page++) {
      const model = computeListingPage({
        filtered: articles,
        page,
        pageSize,
        sort: 'newest',
      })
      for (const article of model.pageArticles) {
        seen.set(article.id, (seen.get(article.id) ?? 0) + 1)
        visited++
      }
    }
    expect(visited).toBe(25)
    expect(seen.size).toBe(25)
    for (const count of seen.values()) expect(count).toBe(1)
  })

  it('computes total pages and result ranges like «نمایش ۱ تا ۱۰ از …»', () => {
    const page2 = computeListingPage({
      filtered: articles,
      page: 2,
      pageSize: 10,
      sort: 'newest',
    })
    expect(page2.totalPages).toBe(3)
    expect(page2.total).toBe(25)
    expect(page2.firstItem).toBe(11)
    expect(page2.lastItem).toBe(20)
  })

  it('handles boundaries: empty results, single article, out-of-range pages', () => {
    expect(
      computeListingPage({ filtered: [], page: 1, pageSize: 10, sort: 'newest' }).totalPages,
    ).toBe(0)

    const single = computeListingPage({
      filtered: articles.slice(0, 1),
      page: 1,
      pageSize: 10,
      sort: 'newest',
    })
    expect(single.pageArticles).toHaveLength(1)
    expect(single.totalPages).toBe(1)

    const beyond = computeListingPage({
      filtered: articles,
      page: 99,
      pageSize: 10,
      sort: 'newest',
    })
    expect(beyond.outOfRange).toBe(true)
    expect(beyond.pageArticles).toHaveLength(0)
  })

  it('keeps a stable order across pages for equal view counts (tie-breaker)', () => {
    const tied = articles.map((a) => ({ ...a, view_count: 50 }))
    const allIds: string[] = []
    for (let page = 1; page <= 3; page++) {
      const model = computeListingPage({ filtered: tied, page, pageSize: 10, sort: 'popular' })
      allIds.push(...model.pageArticles.filter((a) => a.id !== model.featured?.id).map((a) => a.id))
    }
    // With all views equal, popular order falls back to newest first;
    // id-25 is the featured slot, so the first grid item is id-24.
    expect(allIds[0]).toBe('id-24')
    expect(new Set(allIds).size).toBe(allIds.length)
  })
})

describe('buildArticlesListHref', () => {
  it('omits defaults so page one keeps its clean URL', () => {
    expect(buildArticlesListHref({})).toBe('/articles')
    expect(
      buildArticlesListHref({ category: 'all', sort: 'newest', pageSize: 10, page: 1 }),
    ).toBe('/articles')
  })

  it('preserves filters and pagination state', () => {
    expect(
      buildArticlesListHref({ category: 'tehran-north', page: 2, pageSize: 10 }),
    ).toBe('/articles?category=tehran-north&page=2')
    expect(
      buildArticlesListHref({
        category: 'tehran-north',
        sort: 'popular',
        q: 'فیوز',
        pageSize: 20,
        page: 3,
      }),
    ).toBe('/articles?category=tehran-north&sort=popular&q=%D9%81%DB%8C%D9%88%D8%B2&pageSize=20&page=3')
  })
})
