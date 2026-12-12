import { describe, it, expect, vi } from 'vitest'
import {
  requestArticleLinkValidation,
  articleLinkValidationBlocksPublication,
} from '@/lib/article-link-validation-client'

const okBlocked = { status: 'ok', blocked: true, errors: [], warnings: [], checkedLinks: 0 }
const okWarnings = { status: 'ok', blocked: false, errors: [], warnings: [], checkedLinks: 0 }

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status })
}

describe('article link validation client', () => {
  it('sends the required payload and returns the structured result', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse(okBlocked))
    const r = await requestArticleLinkValidation(
      { articleId: 'a1', content: '<p>x</p>', slug: 's1', nextStatus: 'published' },
      { source: 'ArticleEditor', fetchImpl: fetchImpl as unknown as typeof fetch },
    )
    expect(fetchImpl).toHaveBeenCalledWith(
      '/api/admin/articles/validate',
      expect.objectContaining({ method: 'POST' }),
    )
    expect(r).toEqual(okBlocked)
  })

  it('blocks publication when the validator returns blocking issues', async () => {
    const r = await requestArticleLinkValidation(
      { content: '<p>x</p>', slug: 's1', nextStatus: 'published' },
      {
        source: 'ArticleModeration',
        fetchImpl: (async () => jsonResponse(okBlocked)) as unknown as typeof fetch,
      },
    )
    expect(articleLinkValidationBlocksPublication(r, 'published')).toBe(true)
  })

  it('does not block draft saving on warnings', async () => {
    const r = await requestArticleLinkValidation(
      { content: '<p>x</p>', slug: 's1', nextStatus: 'draft' },
      {
        source: 'ArticleEditor',
        fetchImpl: (async () => jsonResponse(okWarnings)) as unknown as typeof fetch,
      },
    )
    expect(articleLinkValidationBlocksPublication(r, 'draft')).toBe(false)
  })

  it('blocks publication on a validator service failure in both publication paths', async () => {
    for (const source of ['ArticleEditor', 'ArticleModeration'] as const) {
      const r = await requestArticleLinkValidation(
        { content: '<p>x</p>', slug: 's1', nextStatus: 'published' },
        { source, fetchImpl: (async () => { throw new Error('network') }) as unknown as typeof fetch },
      )
      expect(r.status).toBe('service-failure')
      expect(articleLinkValidationBlocksPublication(r, 'published')).toBe(true)
    }
  })

  it('blocks publication on an authorization or payload rejection', async () => {
    for (const source of ['ArticleEditor', 'ArticleModeration'] as const) {
      const r = await requestArticleLinkValidation(
        { content: '<p>x</p>', slug: 's1', nextStatus: 'published' },
        { source, fetchImpl: (async () => jsonResponse({ error: 'Forbidden' }, 403)) as unknown as typeof fetch },
      )
      expect(r.status).toBe('rejected')
      expect(articleLinkValidationBlocksPublication(r, 'published')).toBe(true)
    }
  })
})
