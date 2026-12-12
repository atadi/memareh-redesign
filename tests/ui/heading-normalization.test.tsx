import { describe, it, expect } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { createElement } from 'react'
import { ArticleContent } from '@/components/articles/ArticleContent'

const BODY = '<h1 class="article-body-title">عنوان بدنه</h1><p>متن</p>'

describe('ArticleContent heading normalization', () => {
  it('leaves admin/editor preview output untouched by default', () => {
    const html = renderToStaticMarkup(createElement(ArticleContent, { content: BODY, articleId: 'a1' }))
    expect(html).toContain('<h1')
    expect(html).not.toContain('article-normalized-h1')
  })

  it('renders exactly one body H2 with the marker when enabled', () => {
    const html = renderToStaticMarkup(
      createElement(ArticleContent, {
        content: BODY,
        articleId: 'a1',
        normalizeHeadings: true,
      }),
    )
    expect(html).not.toContain('<h1')
    expect(html).toContain('article-body-title article-normalized-h1')
    expect(html).toContain('عنوان بدنه')
    expect(html).toContain('<p>متن</p>')
  })

  it('mirrors custom h1 styling and keeps scoped h2 styling separate', () => {
    const html = renderToStaticMarkup(
      createElement(ArticleContent, {
        content: BODY,
        articleId: 'a1',
        customCss: '.mem-phone-header h1 { color: red; }',
        normalizeHeadings: true,
      }),
    )
    expect(html).toContain('h2.article-normalized-h1')
    expect(html).toContain('data-article-css="a1"')
  })

  it('does not change image lazy-loading markup', () => {
    const img = '<img src="/x.jpg" alt="x">'
    const plain = renderToStaticMarkup(
      createElement(ArticleContent, { content: img, articleId: 'a1', lazyImages: true }),
    )
    const normalized = renderToStaticMarkup(
      createElement(ArticleContent, {
        content: img,
        articleId: 'a1',
        lazyImages: true,
        normalizeHeadings: true,
      }),
    )
    expect(plain).toContain('loading="lazy"')
    expect(normalized).toBe(plain)
  })
})
