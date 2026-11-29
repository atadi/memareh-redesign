import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'

const read = (rel: string) => readFileSync(path.resolve(process.cwd(), rel), 'utf8')

describe('related articles render path', () => {
  it('resolves selections server-side instead of a per-view client fetch', () => {
    const component = read('src/components/articles/RelatedArticles.tsx')
    expect(component).not.toContain('createClient')
    expect(component).not.toContain('article_related_articles')
    expect(component).not.toContain('useState<RelatedArticle[]>')

    const page = read('src/app/articles/[slug]/page.tsx')
    expect(page).toContain('getCachedRelatedArticles')
    expect(page).toContain('articles={relatedArticles}')
    expect(page).toMatch(/tags:\s*\[\s*["']article-related["']\s*\]/)

    const action = read('src/actions/revalidate.ts')
    expect(action).toContain("revalidateTag('article-related', 'max')")
  })

  it('declares responsive sizes for the related-card images', () => {
    const component = read('src/components/articles/RelatedArticles.tsx')
    expect(component).toContain('sizes="(max-width: 768px) 90vw, 283px"')
  })

  it('reuses the cached article fetch for metadata', () => {
    const page = read('src/app/articles/[slug]/page.tsx')
    const meta = page.slice(page.indexOf('export async function generateMetadata'))
    expect(meta).toContain('getCachedArticle(slug)')
    expect(meta).not.toContain('.from("articles")')
  })

  it('skips profile/admin lookups when comments have no user ids', () => {
    const page = read('src/app/articles/[slug]/page.tsx')
    expect(page).toMatch(/userIds\.length\s*\?\s*await Promise\.all/)
  })
})

describe('editor related-article search covers all published articles', () => {
  it('fetches the full lightweight candidate pool once and filters locally', () => {
    const editor = read('src/components/admin/ArticleEditor.tsx')
    expect(editor).not.toMatch(/\.order\('title'\)\s*\n?\s*\.limit\(20\)/)
    expect(editor).toContain('relatedArticlesCacheRef')
    expect(editor).toContain("limit(1000)")
    expect(editor).toContain("select('id, title, slug, category')")
    expect(editor).toContain("eq('status', 'published')")
  })
})
