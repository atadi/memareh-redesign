import { describe, it, expect } from 'vitest'
import {
  ALL_CATEGORY_VALUE,
  ALL_CATEGORY_LABEL,
  DEFAULT_PAGE_SIZE,
  toCategoryTitleMap,
  resolveCategoryFilter,
  resolvePageSize,
  resolvePageNumber,
} from '../src/lib/article-categories'

const categories = [
  { id: 'tehran-north', title: 'برقکار شمال تهران' },
  { id: 'tehran-west', title: 'برقکار غرب تهران' },
]

describe('article category helpers (database-driven)', () => {
  it('treats "all" as a virtual filter value only', () => {
    expect(ALL_CATEGORY_VALUE).toBe('all')
    expect(ALL_CATEGORY_LABEL).toBe('همه مقالات')
  })

  it('builds a category id → Persian title map', () => {
    const map = toCategoryTitleMap(categories)
    expect(map['tehran-north']).toBe('برقکار شمال تهران')
    expect(map['tehran-west']).toBe('برقکار غرب تهران')
    expect(Object.keys(map)).toHaveLength(2)
  })

  describe('resolveCategoryFilter', () => {
    it('accepts known category ids', () => {
      expect(resolveCategoryFilter('tehran-north', categories)).toBe('tehran-north')
    })

    it('collapses unknown, malformed and legacy values to "all"', () => {
      expect(resolveCategoryFilter('safety_tips', categories)).toBe(ALL_CATEGORY_VALUE)
      expect(resolveCategoryFilter('DROP TABLE', categories)).toBe(ALL_CATEGORY_VALUE)
      expect(resolveCategoryFilter('', categories)).toBe(ALL_CATEGORY_VALUE)
      expect(resolveCategoryFilter(undefined, categories)).toBe(ALL_CATEGORY_VALUE)
    })

    it('keeps the virtual "all" filter', () => {
      expect(resolveCategoryFilter('all', categories)).toBe(ALL_CATEGORY_VALUE)
    })
  })

  describe('resolvePageSize', () => {
    it('accepts only 10/20/30', () => {
      expect(resolvePageSize('10')).toBe(10)
      expect(resolvePageSize('20')).toBe(20)
      expect(resolvePageSize('30')).toBe(30)
    })

    it('falls back to the default for arbitrary page sizes', () => {
      expect(resolvePageSize('100')).toBe(DEFAULT_PAGE_SIZE)
      expect(resolvePageSize('15')).toBe(DEFAULT_PAGE_SIZE)
      expect(resolvePageSize('-10')).toBe(DEFAULT_PAGE_SIZE)
      expect(resolvePageSize('abc')).toBe(DEFAULT_PAGE_SIZE)
      expect(resolvePageSize(undefined)).toBe(DEFAULT_PAGE_SIZE)
    })

    it('uses the first value when the param is repeated', () => {
      expect(resolvePageSize(['20', '30'])).toBe(20)
    })
  })

  describe('resolvePageNumber', () => {
    it('accepts valid positive integers', () => {
      expect(resolvePageNumber('1')).toBe(1)
      expect(resolvePageNumber('7')).toBe(7)
    })

    it('collapses malformed, zero, negative and non-integer values to page 1', () => {
      expect(resolvePageNumber('0')).toBe(1)
      expect(resolvePageNumber('-2')).toBe(1)
      expect(resolvePageNumber('2.5')).toBe(1)
      expect(resolvePageNumber('abc')).toBe(1)
      expect(resolvePageNumber(undefined)).toBe(1)
      expect(resolvePageNumber('99999999999999999999')).toBe(1)
    })

    it('uses the first value when the param is repeated', () => {
      expect(resolvePageNumber(['3', '1'])).toBe(3)
    })
  })
})
