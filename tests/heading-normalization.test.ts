import { describe, it, expect } from 'vitest'
import { sanitizeHtml } from '@/lib/html-sanitizer'
import { scopeArticleCss } from '@/lib/article-css'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const BODY_H1 = '<h1 class="article-body-title">عنوان بدنه</h1>'

describe('render-only heading normalization', () => {
  it('keeps default sanitizer behavior unchanged (write-time path)', () => {
    const out = sanitizeHtml(BODY_H1)
    expect(out).toContain('<h1')
    expect(out).toContain('article-body-title')
    expect(out).not.toContain('article-normalized-h1')
  })

  it('demotes body H1 to H2 preserving text and classes', () => {
    const out = sanitizeHtml(BODY_H1, { normalizeBodyHeadings: true })
    expect(out).not.toContain('<h1')
    expect(out).toContain('<h2')
    expect(out).toContain('article-body-title article-normalized-h1')
    expect(out).toContain('عنوان بدنه')
  })

  it('preserves sanitization security with the option enabled', () => {
    const out = sanitizeHtml(
      '<h1 class="x" onclick="evil()">safe</h1><script>alert(1)</script><a href="javascript:alert(1)">x</a>',
      { normalizeBodyHeadings: true },
    )
    expect(out).not.toContain('script')
    expect(out).not.toContain('onclick')
    expect(out).not.toContain('javascript:')
    expect(out).toContain('<h2')
  })

  it('is idempotent', () => {
    const once = sanitizeHtml(BODY_H1, { normalizeBodyHeadings: true })
    const twice = sanitizeHtml(once, { normalizeBodyHeadings: true })
    expect(twice).toBe(once)
    expect(twice.match(/article-normalized-h1/g)).toHaveLength(1)
  })

  it('mirrors scoped CSS h1 rules onto the normalized H2 marker only when requested', () => {
    const css = '.mem-phone-header h1 { color: red; } .other { color: blue; }'
    const plain = scopeArticleCss(css, 'a1')
    const normalized = scopeArticleCss(css, 'a1', { normalizeHeadings: true })

    expect(plain).toContain('h1 { color: red; }')
    expect(plain).not.toContain('article-normalized-h1')
    expect(normalized).toContain('h1 { color: red; }')
    expect(normalized).toContain('h2.article-normalized-h1 { color: red; }')
    expect(normalized.match(/color: red/g)).toHaveLength(2)
    expect(normalized.match(/color: blue/g)).toHaveLength(1)
  })

  it('does not rewrite h1 inside class names or attribute values', () => {
    const css = '.shn-h1 { color: red; }'
    const out = scopeArticleCss(css, 'a1', { normalizeHeadings: true })
    expect(out).toContain('.shn-h1 { color: red; }')
    expect(out).not.toContain('.shn-h2.article-normalized-h1')
  })

  it('keeps global design parity for normalized headings', () => {
    const css = readFileSync(resolve(process.cwd(), 'src/styles/article-content.css'), 'utf8')
    expect(css).toMatch(/\.article-content h2\.article-normalized-h1\s*\{[^}]*font-size:\s*clamp\(1\.7rem/)
  })
})
