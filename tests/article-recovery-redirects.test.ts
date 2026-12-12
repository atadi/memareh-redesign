// Regression tests for the verified historical article URL recovery redirects
// (Strategy 1, finalized 2026-12 read-only investigation).
//
// Contract enforced here:
// - All 10 authorized mappings exist with permanent: true and EXACT paths.
// - The pre-existing /index.html and Moshiriyeh redirects are preserved.
// - Sources are unique — Next.js redirects() with duplicate sources would be
//   a deployment-time conflict.
// - No source equals any destination and no destination is itself a source:
//   the set is chain- and loop-free (one hop to a live article).
// - Every source and destination path is a well-formed /articles/<slug> path
//   with a valid article slug (no whitespace, no path separators).

import { describe, it, expect } from 'vitest'
import { buildPublicRedirects } from '../src/lib/public-redirects'
import { isValidArticleSlug } from '../src/lib/article-urls'

const MAPPINGS: Array<[string, string]> = [
  [
    '/articles/brghkar-sadghih-thran-aazam-fvri-zir-dghighh-bhsvrt-shbanhrvzi',
    '/articles/barghkar-sadeghiyeh-tehran-ezaam-fori-shabane-roozi',
  ],
  [
    '/articles/aazam-fvri-brghkarivsf-abad-rfa-atsali-brgh-khrabi-tlfn-nsbiat-brghkari',
    '/articles/barghkar-yousef-abad-tehran-raf-etesali-fori',
  ],
  [
    '/articles/aazam-fvri-brghkarmhlh-bazar-rfa-atsali-brgh-khrabi-tlfn-nsbiat-brghkari',
    '/articles/barghkar-bazaar-tehran-ezaam-be-mahdoude-bazaar',
  ],
  ['/articles/nasb-taviz-priz-kelid-bargh', '/articles/nasb-taviz-priz-va-kilid-bargh-tehran'],
  ['/articles/brghkarfori', '/articles/brghkar-fori-tehran'],
  [
    '/articles/brghkar-aazam-fvri-brghkaraghdsih-rfa-atsali-brghkhrabi-tlfn-mhlh-aghdsihnsbiatbrghkarimntghh-aghdsih',
    '/articles/barghkar-aghdasiyeh-tehran-raf-etesali-ezaam-fori',
  ],
  ['/articles/nasb-tamir-luster', '/articles/nasb-tamir-luster-tehran'],
  ['/articles/barghkar-vanak-molasadra', '/articles/barghkar-vanak-tehran'],
  [
    '/articles/rfa-atsali-tlfn-v-rvshhai-aibiabi-kht-tlfn-sabt-kianshhr',
    '/articles/brghkar-kianshhr',
  ],
  [
    '/articles/barghkar-piroozi-tehran-khadamat-bargh-ezaam-be-mahal',
    '/articles/rfa-atsali-brgh-v-aazam-fvri-brghkar-pirvzi',
  ],
  [
    '/articles/nsb-v-srvis-kvlr-abi-amvzsh-v-khdmat-nghdari-afzaish-khnkknndgi-v-kahsh-msrf-brgh-ba-grvh-mamarh',
    '/articles/nasb-service-cooler-abi-tehran',
  ],
]

const redirects = buildPublicRedirects()
const bySource = new Map(redirects.map((r) => [r.source, r]))

describe('article recovery redirects: authorized mappings', () => {
  it.each(MAPPINGS)('permanently redirects %s to %s', (source, destination) => {
    const entry = bySource.get(source)
    expect(entry, `missing redirect for ${source}`).toBeDefined()
    expect(entry?.destination).toBe(destination)
    expect(entry?.permanent).toBe(true)
  })

  it('permanently maps the verified historical cooler slug to its current article', () => {
    const source =
      '/articles/nsb-v-srvis-kvlr-abi-amvzsh-v-khdmat-nghdari-afzaish-khnkknndgi-v-kahsh-msrf-brgh-ba-grvh-mamarh'
    expect(bySource.get(source)).toEqual({
      source,
      destination: '/articles/nasb-service-cooler-abi-tehran',
      permanent: true,
    })
  })

  it('contains the 11 authorized recovery redirects plus the pre-existing Moshiriyeh redirect', () => {
    const articleRedirects = redirects.filter((r) => r.source.startsWith('/articles/'))
    expect(articleRedirects).toHaveLength(12)
    const authorizedSources = new Set(MAPPINGS.map(([source]) => source))
    authorizedSources.add(
      '/articles/brghkarbrghkar-mshirih-aazam-fvri-brghkar-rfa-atsali-brgh-khrabi-tlfn-nsbiat-brghkari',
    )
    const articleSources = new Set(articleRedirects.map((r) => r.source))
    expect(articleSources).toEqual(authorizedSources)
  })
})

describe('article recovery redirects: pre-existing entries preserved', () => {
  it('permanently redirects /index.html to the homepage', () => {
    expect(bySource.get('/index.html')).toEqual({
      source: '/index.html',
      destination: '/',
      permanent: true,
    })
  })

  it('permanently redirects the Moshirieh legacy slug', () => {
    expect(bySource.get(
      '/articles/brghkarbrghkar-mshirih-aazam-fvri-brghkar-rfa-atsali-brgh-khrabi-tlfn-nsbiat-brghkari',
    )).toEqual({
      source:
        '/articles/brghkarbrghkar-mshirih-aazam-fvri-brghkar-rfa-atsali-brgh-khrabi-tlfn-nsbiat-brghkari',
      destination: '/articles/barghkar-moshiriyeh-tehran-ezaam-fori-raf-etesali',
      permanent: true,
    })
  })
})

describe('article recovery redirects: chain and loop safety', () => {
  it('has unique sources (no duplicate redirect keys)', () => {
    const sources = redirects.map((r) => r.source)
    expect(new Set(sources).size).toBe(sources.length)
  })

  it('never redirects a source to another redirect source (no chains)', () => {
    const sources = new Set(redirects.map((r) => r.source))
    for (const r of redirects) {
      expect(sources.has(r.destination)).toBe(false)
    }
  })

  it('never redirects a source to itself (no loops)', () => {
    for (const r of redirects) {
      expect(r.destination).not.toBe(r.source)
    }
  })
})

describe('article recovery redirects: well-formed paths', () => {
  it('uses valid article slugs for every /articles/ source and destination', () => {
    for (const r of redirects) {
      if (r.source.startsWith('/articles/')) {
        expect(isValidArticleSlug(r.source.slice('/articles/'.length))).toBe(true)
      }
      if (r.destination.startsWith('/articles/')) {
        expect(isValidArticleSlug(r.destination.slice('/articles/'.length))).toBe(true)
      }
    }
  })

  it('keeps exact-path /articles/ sources without trailing slashes or query strings', () => {
    for (const r of redirects) {
      if (r.source.startsWith('/articles/')) {
        expect(r.source.endsWith('/')).toBe(false)
        expect(r.source).not.toContain('?')
      }
      if (r.destination.startsWith('/articles/')) {
        expect(r.destination.endsWith('/')).toBe(false)
        expect(r.destination).not.toContain('?')
      }
    }
  })
})
