/**
 * Pure helpers for rendering article-body images.
 *
 * Article HTML is stored as authored — these transforms apply render-time
 * attributes only and never feed back into stored content.
 */

const IMG_WITHOUT_LOADING = /<img\b(?![^>]*\bloading\s*=)/gi

/**
 * Add `loading="lazy"` to content images.
 *
 * The featured/hero image is rendered separately (eager, priority) by the
 * article page. When that hero exists, every body image is below the fold and
 * can lazy-load (`lazyAll`). When there is no hero, the first body image may
 * itself be the LCP element, so it stays eager and the rest lazy-load.
 *
 * Images that already declare a `loading` attribute are left untouched.
 */
export function markContentImagesLazy(
  html: string,
  { lazyAll }: { lazyAll: boolean },
): string {
  if (!html) return html
  let index = 0
  return html.replace(IMG_WITHOUT_LOADING, (match) => {
    index++
    if (!lazyAll && index === 1) return match
    return match.replace(/<img\b/i, '<img loading="lazy"')
  })
}
