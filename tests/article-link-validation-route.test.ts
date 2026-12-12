import { describe, it, expect, vi, beforeEach } from 'vitest'

const assertIsAdmin = vi.fn()
const from = vi.fn()

vi.mock('@/lib/admin/guard', () => ({
  assertIsAdmin: (...args: unknown[]) => assertIsAdmin(...args),
}))
vi.mock('@/lib/supabase/admin', () => ({
  createSupabaseAdmin: () => ({ from }),
}))

import { POST } from '@/app/api/admin/articles/validate/route'

function request(body: unknown) {
  return new Request('http://localhost/api/admin/articles/validate', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
}

function chain(result: { data: unknown; error: unknown }) {
  return { select: vi.fn(async () => result) }
}

beforeEach(() => {
  assertIsAdmin.mockReset()
  from.mockReset()
})

describe('article link validation route', () => {
  it('requires an authenticated administrator before catalog access', async () => {
    assertIsAdmin.mockRejectedValueOnce(new Error('Unauthorized'))
    const r = await POST(request({ content: '<p>x</p>', slug: 'a', nextStatus: 'published' }))
    expect(r.status).toBe(401)
    expect(from).not.toHaveBeenCalled()
  })

  it('rejects non-administrator users', async () => {
    assertIsAdmin.mockRejectedValueOnce(new Error('Forbidden'))
    const r = await POST(request({ content: '<p>x</p>', slug: 'a', nextStatus: 'published' }))
    expect(r.status).toBe(403)
    expect(from).not.toHaveBeenCalled()
  })

  it('validates the payload and rejects oversized content', async () => {
    assertIsAdmin.mockResolvedValueOnce({ id: 'admin' })
    const r = await POST(request({ content: 'x'.repeat(1_000_001), slug: 'a', nextStatus: 'published' }))
    expect(r.status).toBe(413)
    expect(from).not.toHaveBeenCalled()
  })

  it('prevents publication when catalog access fails and offers a retry', async () => {
    assertIsAdmin.mockResolvedValueOnce({ id: 'admin' })
    from.mockReturnValueOnce(chain({ data: null, error: { message: 'db down' } }))
    const r = await POST(request({ content: '<a href="/articles/foo">x</a>', slug: 'a', nextStatus: 'published' }))
    expect(r.status).toBe(503)
    const body = await r.json()
    expect(body.error).toBeTruthy()
    expect(body.retry).toBe(true)
  })

  it('returns structured warnings for redirect and self links', async () => {
    assertIsAdmin.mockResolvedValueOnce({ id: 'admin' })
    from.mockReturnValueOnce(chain({
      data: [
        { slug: 'nasb-taviz-priz-va-kilid-bargh-tehran', status: 'published' },
        { slug: 'stablizer-chist', status: 'published' },
      ],
      error: null,
    }))
    const r = await POST(request({
      content: '<a href="/articles/nasb-taviz-priz-kelid-bargh">x</a><a href="/articles/stablizer-chist">x</a>',
      slug: 'stablizer-chist',
      nextStatus: 'published',
    }))
    expect(r.status).toBe(200)
    const body = await r.json()
    expect(body.blocked).toBe(false)
    expect(body.errors).toHaveLength(0)
    expect(body.warnings.map((w: { code: string }) => w.code)).toEqual(
      expect.arrayContaining(['redirect-link', 'self-link']),
    )
  })

  it('blocks newly introduced invalid article links', async () => {
    assertIsAdmin.mockResolvedValueOnce({ id: 'admin' })
    from.mockReturnValueOnce(chain({
      data: [{ slug: 'barghkar-mojtama-maskoni-tehran', status: 'published' }],
      error: null,
    }))
    const r = await POST(request({
      content: '<a href="/articles/barghkar-mojtama-maskooni-tehran">x</a>',
      slug: 'stablizer-chist',
      nextStatus: 'published',
    }))
    expect(r.status).toBe(200)
    const body = await r.json()
    expect(body.blocked).toBe(true)
    expect(body.errors[0].code).toBe('invalid-article')
    expect(body.errors[0].suggestedHref).toBe(
      'https://www.memareh.com/articles/barghkar-mojtama-maskoni-tehran',
    )
  })
})
