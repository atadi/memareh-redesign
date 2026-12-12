'use client'

import type { ArticleLinkValidationResult } from '@/lib/article-link-validation'

export type ArticleLinkValidationSource = 'ArticleEditor' | 'ArticleModeration'

export type ArticleLinkValidationOutcome =
  | ({ status: 'ok' } & ArticleLinkValidationResult)
  | { status: 'service-failure'; message_fa: string }
  | { status: 'rejected'; message_fa: string }

export interface ArticleLinkValidationRequest {
  articleId?: string | null
  content: string
  slug: string
  nextStatus: string
}

export interface ArticleLinkValidationClientOptions {
  source: ArticleLinkValidationSource
  fetchImpl?: typeof fetch
}

/**
 * Calls the admin-only validation endpoint. It never mutates content. A failed
 * validation call is surfaced to the caller so publication can be stopped; the
 * caller decides whether a draft save may continue.
 */
export async function requestArticleLinkValidation(
  input: ArticleLinkValidationRequest,
  options: ArticleLinkValidationClientOptions,
): Promise<ArticleLinkValidationOutcome> {
  const { source, fetchImpl = fetch } = options
  try {
    const response = await fetchImpl('/api/admin/articles/validate', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        articleId: input.articleId || null,
        content: input.content,
        slug: input.slug,
        nextStatus: input.nextStatus,
      }),
    })

    if (!response.ok) {
      const body = await response.json().catch(() => ({})) as { error?: string }
      return {
        status: 'rejected',
        message_fa: rejectionMessage(source, response.status, body.error),
      }
    }

    const result = await response.json() as ArticleLinkValidationResult
    return {
      status: 'ok',
      blocked: Boolean(result.blocked),
      errors: result.errors ?? [],
      warnings: result.warnings ?? [],
      checkedLinks: result.checkedLinks ?? 0,
    }
  } catch {
    return {
      status: 'service-failure',
      message_fa: serviceFailureMessage(source),
    }
  }
}

/**
 * Publication-blocking policy. Draft and archive saves always remain
 * available. Published/scheduled paths block on any outcome that did not
 * complete validation or that returned blocking issues.
 */
export function articleLinkValidationBlocksPublication(
  outcome: ArticleLinkValidationOutcome,
  nextStatus: string,
): boolean {
  if (nextStatus !== 'published' && nextStatus !== 'scheduled') return false
  if (outcome.status !== 'ok') return true
  return outcome.blocked
}

function serviceFailureMessage(source: ArticleLinkValidationSource): string {
  return `اعتبارسنجی لینک‌های داخلی انجام نشد (${source}). انتشار متوقف شد؛ لطفاً دوباره تلاش کنید.`
}

function rejectionMessage(
  source: ArticleLinkValidationSource,
  status: number,
  serverError?: string,
): string {
  if (status === 401) {
    return `اعتبارسنجی لینک‌های داخلی انجام نشد (${source}): ابتدا وارد شوید.`
  }
  if (status === 403) {
    return `اعتبارسنجی لینک‌های داخلی انجام نشد (${source}): دسترسی مدیریتی لازم است.`
  }
  if (status === 413) {
    return `اعتبارسنجی لینک‌های داخلی انجام نشد (${source}): محتوا برای بررسی بسیار بزرگ است.`
  }
  if (status === 404) {
    return `اعتبارسنجی لینک‌های داخلی انجام نشد (${source}): مقاله موردنظر یافت نشد.`
  }
  const detail = serverError ? ` — ${serverError}` : ''
  return `اعتبارسنجی لینک‌های داخلی انجام نشد (${source})${detail}`
}
