import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import {
  normalizeSearchQuery,
  normalizeSearchableText,
  articleMatchesQuery,
  MAX_SEARCH_QUERY_LENGTH,
} from '../src/lib/article-search'
import { buildArticlesIndexMetadata } from '../src/lib/seo'

const read = (rel: string) => readFileSync(path.resolve(process.cwd(), rel), 'utf8')

describe('normalizeSearchQuery', () => {
  it('trims whitespace and lowercases Latin input', () => {
    expect(normalizeSearchQuery('  TehranPars  ')).toBe('tehranpars')
  })

  it('folds Arabic/Persian character variants', () => {
    // Arabic ي + ك must match Persian ی + ک
    expect(normalizeSearchQuery('برقكار يوسف')).toBe(normalizeSearchQuery('برقکار یوسف'))
    expect(normalizeSearchQuery('يوسف')).toBe('یوسف')
    expect(normalizeSearchQuery('برقكار')).toBe('برقکار')
  })

  it('caps length to a sane maximum', () => {
    const long = 'a'.repeat(300)
    expect(normalizeSearchQuery(long)).toHaveLength(MAX_SEARCH_QUERY_LENGTH)
  })

  it('treats missing/empty input as no search', () => {
    expect(normalizeSearchQuery(null)).toBe('')
    expect(normalizeSearchQuery(undefined)).toBe('')
    expect(normalizeSearchQuery('   ')).toBe('')
  })
})

describe('normalizeSearchableText', () => {
  it('applies the same folding to searchable content', () => {
    expect(normalizeSearchableText('برقكار')).toBe('برقکار')
    expect(normalizeSearchableText('BarghKar')).toBe('barghkar')
    expect(normalizeSearchableText(null)).toBe('')
  })
})

describe('articleMatchesQuery', () => {
  const article = {
    title: 'برقکار تهرانپارس – رفع اتصالی و تعمیر سیم‌کشی',
    excerpt: 'اعزام فوری برقکار به منطقه تهرانپارس',
    slug: 'barghkar-tehranpars-raf-etesali-tamir-simkeshi',
  }

  it('matches by title, excerpt and slug (case-insensitive)', () => {
    expect(articleMatchesQuery(article, 'تهرانپارس')).toBe(true)
    expect(articleMatchesQuery(article, 'اعزام فوری')).toBe(true)
    expect(articleMatchesQuery(article, 'simkeshi')).toBe(true)
    expect(articleMatchesQuery(article, 'simkeshI'.toLocaleLowerCase())).toBe(true)
  })

  it('matches Arabic keyboard variants against Persian content', () => {
    expect(articleMatchesQuery(article, normalizeSearchQuery('برقكار تهرانپارس'))).toBe(true)
  })

  it('returns everything (no filtering) for an empty query', () => {
    expect(articleMatchesQuery(article, '')).toBe(true)
  })

  it('rejects non-matching terms', () => {
    expect(articleMatchesQuery(article, 'ونک')).toBe(false)
  })
})

describe('search SEO and implementation guards', () => {
  it('search-result URLs are noindex,follow with a stable /articles canonical', () => {
    const m = buildArticlesIndexMetadata('https://www.memareh.com', { q: 'تهرانپارس' })
    expect(m.robots).toEqual({ index: false, follow: true })
    expect(m.alternates?.canonical).toBe('https://www.memareh.com/articles')
    const m2 = buildArticlesIndexMetadata('https://www.memareh.com', {
      category: 'troubleshooting',
      q: 'تهرانپارس',
    })
    expect(m2.robots).toEqual({ index: false, follow: true })
    expect(m2.alternates?.canonical).toBe('https://www.memareh.com/articles')
  })

  it('the plain listing stays indexable', () => {
    const m = buildArticlesIndexMetadata('https://www.memareh.com')
    expect(m.robots).toEqual({ index: true, follow: true })
  })

  it('the listing filters its cached card dataset in memory (no per-term query)', () => {
    const page = read('src/app/articles/page.tsx')
    expect(page).toContain('normalizeSearchQuery')
    expect(page).toContain('articleMatchesQuery')
    expect(page).not.toMatch(/\.ilique|\biLIKE\b/)
    expect(page).not.toMatch(/\.select\(\s*['"`]\*['"`]/)
  })

  it('the filter bar submits q via the form and preserves category/sort', () => {
    const filterBar = read('src/components/articles/ArticleFilterBar.tsx')
    expect(filterBar).toContain('name="q"')
    expect(filterBar).toContain('type="submit"')
    expect(filterBar).toContain('clearSearch')
  })
})