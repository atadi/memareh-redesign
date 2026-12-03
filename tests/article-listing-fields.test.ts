import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'

const read = (rel: string) => readFileSync(path.resolve(process.cwd(), rel), 'utf8')

describe('articles listing ships card data only', () => {
  const listing = read('src/app/articles/page.tsx')
  const cardModule = read('src/lib/article-card.ts')

  it('does not fetch article bodies or custom CSS for the listing', () => {
    const fields = cardModule.match(/const CARD_FIELDS =\s*'([^']+)'/)?.[1]
    expect(fields, 'CARD_FIELDS must be declared').toBeTruthy()
    for (const forbidden of ['content', 'custom_css', 'meta_title', 'og_image']) {
      expect(fields!.split(', ').map(f => f.trim())).not.toContain(forbidden)
    }
    expect(listing).not.toMatch(/\.select\(\s*['"`]\*['"`]/)
  })

  it('caches card data and exposes an invalidation tag', () => {
    expect(listing).toContain('unstable_cache')
    expect(listing).toContain("tags: ['articles-list']")
    const action = read('src/actions/revalidate.ts')
    expect(action).toContain("revalidateTag('articles-list', 'max')")
  })

  it('keeps filter- and sort-dependent behavior (no force-static)', () => {
    expect(listing).not.toContain('force-static')
    expect(listing).toContain('searchParams')
    expect(listing).toContain("eq('category', category)")
    expect(listing).toContain("order('view_count'")
    expect(listing).toContain("order('published_at'")
  })

  it('ArticleCard renders server-side (no client bundle, no hydration)', () => {
    expect(read('src/components/articles/ArticleCard.tsx')).not.toContain("'use client'")
  })
})
