import { describe, it, expect } from 'vitest'
import { markContentImagesLazy } from '../src/lib/article-images'

describe('markContentImagesLazy', () => {
  const html = '<p>a</p><img src="1.jpg"><p>b</p><img src="2.jpg" loading="eager"><p>c</p><img src="3.jpg">'

  it('lazy-loads every body image when an eager hero exists above', () => {
    const out = markContentImagesLazy(html, { lazyAll: true })
    expect(out).toContain('<img loading="lazy" src="1.jpg">')
    expect(out).toContain('<img loading="lazy" src="3.jpg">')
    // Author-declared loading attributes are respected.
    expect(out).toContain('<img src="2.jpg" loading="eager">')
  })

  it('keeps the first body image eager when there is no hero (possible LCP)', () => {
    const out = markContentImagesLazy(html, { lazyAll: false })
    expect(out).toContain('<img src="1.jpg">')
    expect(out).toContain('<img loading="lazy" src="3.jpg">')
  })

  it('is a no-op on empty input', () => {
    expect(markContentImagesLazy('', { lazyAll: true })).toBe('')
  })
})
