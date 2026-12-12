'use client'

import { AlertTriangle, CheckCircle2, XCircle } from 'lucide-react'
import type { ArticleLinkValidationOutcome } from '@/lib/article-link-validation-client'

interface ArticleLinkValidationNoticeProps {
  outcome: ArticleLinkValidationOutcome | null
  /** Optional article title shown when the moderation list validates a row. */
  articleTitle?: string
}

function severityIcon(severity: 'error' | 'warning') {
  return severity === 'error' ? (
    <XCircle className="w-4 h-4 text-red-600 shrink-0" />
  ) : (
    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
  )
}

/**
 * Shared, compact validator result panel. It never mutates content and is only
 * used to make link-validation results readable inside the admin workflows.
 */
export function ArticleLinkValidationNotice({
  outcome,
  articleTitle,
}: ArticleLinkValidationNoticeProps) {
  if (!outcome) return null

  const serviceProblem = outcome.status !== 'ok'
  const errors = outcome.status === 'ok' ? outcome.errors : []
  const warnings = outcome.status === 'ok' ? outcome.warnings : []
  const blocked = outcome.status === 'ok' && outcome.blocked

  return (
    <div
      dir="rtl"
      className={`mb-4 rounded-lg border p-3 text-sm ${
        serviceProblem
          ? 'border-red-200 bg-red-50'
          : errors.length > 0
            ? 'border-red-200 bg-red-50'
            : warnings.length > 0
              ? 'border-amber-200 bg-amber-50'
              : 'border-green-200 bg-green-50'
      }`}
    >
      <div className="flex items-start gap-2">
        {serviceProblem ? (
          <XCircle className="w-5 h-5 text-red-600 shrink-0" />
        ) : blocked ? (
          <XCircle className="w-5 h-5 text-red-600 shrink-0" />
        ) : warnings.length > 0 ? (
          <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />
        ) : (
          <CheckCircle2 className="w-5 h-5 text-green-600 shrink-0" />
        )}
        <div className="space-y-2">
          <div className="font-semibold">
            {serviceProblem
              ? 'اعتبارسنجی لینک‌های داخلی انجام نشد'
              : blocked
                ? 'انتشار به دلیل لینک‌های داخلی نامعتبر متوقف شد'
                : errors.length === 0 && warnings.length === 0
                  ? 'لینک‌های داخلی بررسی شد: ایرادی پیدا نشد'
                  : 'نتیجه اعتبارسنجی لینک‌های داخلی'}
          </div>

          {serviceProblem && (
            <div className="text-red-700">
              {(outcome as { message_fa: string }).message_fa}
            </div>
          )}

          {!serviceProblem && blocked && (
            <div className="text-red-700">
              ذخیره پیشنویس همچنان مجاز است، اما انتشار تا اصلاح لینک‌های زیر متوقف می‌ماند.
            </div>
          )}

          {articleTitle && (
            <div className="text-gray-600">
              مقاله: <span className="font-medium">{articleTitle}</span>
            </div>
          )}

          {[...errors, ...warnings].map((issue, index) => (
            <div key={`${issue.code}-${issue.href}-${index}`} className="flex items-start gap-2">
              {severityIcon(issue.severity)}
              <div className="space-y-1">
                <div className={issue.severity === 'error' ? 'text-red-700' : 'text-amber-700'}>
                  {issue.message_fa}
                </div>
                <div className="text-gray-600 break-all font-mono text-xs">{issue.href}</div>
                {issue.suggestedHref && (
                  <div className="text-gray-600 break-all text-xs">
                    پیشنهاد: <span className="font-mono">{issue.suggestedHref}</span>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

export default ArticleLinkValidationNotice
