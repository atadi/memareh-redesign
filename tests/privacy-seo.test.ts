import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { buildPrivacyMetadata, buildPublicSitemap } from '@/lib/seo'

const root = path.resolve(process.cwd())
const read = (p: string) => readFileSync(path.join(root, p), 'utf8')

const SITE_URL = 'https://www.memareh.com'

describe('privacy page metadata', () => {
  const meta = buildPrivacyMetadata(SITE_URL)

  it('has a natural Persian title and description', () => {
    expect(meta.title).toBe('سیاست حریم خصوصی گروه معماره')
    expect(meta.description).toContain('حریم خصوصی')
    expect(meta.description).toContain('تحلیل')
  })

  it('is self-canonical and indexable', () => {
    expect(meta.alternates).toEqual({ canonical: `${SITE_URL}/privacy` })
    expect(meta.robots).toEqual({ index: true, follow: true })
  })

  it('keeps centralized OpenGraph/Twitter conventions', () => {
    expect(meta.openGraph).toMatchObject({
      url: `${SITE_URL}/privacy`,
      locale: 'fa_IR',
      type: 'website',
    })
    expect(meta.twitter).toMatchObject({ card: 'summary_large_image' })
  })
})

describe('privacy page source', () => {
  const page = read('src/app/privacy/page.tsx')

  it('declares exactly one H1 with the approved title', () => {
    expect(page.match(/<h1[\s>]/g)).toHaveLength(1)
    expect(page).toContain('سیاست حریم خصوصی')
  })

  it('uses centralized metadata and no client-side analytics code', () => {
    expect(page).toContain('buildPrivacyMetadata(getSiteUrl())')
    expect(page).not.toContain('gtag(')
    expect(page).not.toContain('trackContactInteraction')
  })

  it('covers all eleven approved customer-facing sections and removes internal content', () => {
    for (const heading of [
      '۱. درباره گروه معماره',
      '۲. اطلاعات مورد استفاده در وب',
      '۳. ابزارهای تحلیل بازدید',
      '۴. رضایت شما برای استفاده از ابزارهای تحلیل',
      '۵. کوکی',
      '۶. اندازه',
      '۷. ارتباط تلفنی و واتساپ',
      '۸. نگهداری اطلاعات',
      '۹. مدیریت ترجیحات حریم خصوصی',
      '۱۰. تغییرات سیاست حریم خصوصی',
      '۱۱. تماس با گروه معماره',
    ]) {
      expect(page).toContain(heading)
    }
    expect(page).toContain('گروه معماره (Memareh Group)')
    expect(page).toContain('Google Analytics')
    expect(page).toContain('Vercel Analytics')
    // Internal draft / implementation / owner-question content must be gone.
    for (const removed of [
      'پیش‌نویس',
      'G-EVR583NXGN',
      '517240973',
      'VERCEL_ENV',
      'Preview',
      'localStorage',
      'اطلاعاتی که نیاز به تأیید مالک',
      'Builder',
      'REVIEWABLE',
      'تضمین حقوقی',
    ]) {
      expect(page).not.toContain(removed)
    }
  })

  it('renders exactly one functional consent control set, replacing the placeholders', () => {
    expect(page.match(/ConsentPreferenceControl/g)).toHaveLength(2) // import + one render
    expect(page).not.toContain('[پذیرش ابزارهای تحلیل]')
    expect(page).not.toContain('[رد ابزارهای تحلیل]')
    expect(page).not.toContain('[بازنشانی انتخاب]')
    expect(read('src/components/ConsentBanner.tsx')).toContain('بازنشانی انتخاب')
  })

  it('uses verified public business contact constants and no invented contact data', () => {
    expect(page).toContain('SITE_TEL_HREF')
    expect(page).toContain('SITE_WHATSAPP_HREF')
    expect(page).toContain('SITE_PHONE_DISPLAY')
    expect(page).not.toContain('@gmail.com')
    expect(page).not.toContain('info@')
    expect(page).not.toContain('نشانی دفتر')
  })

  it('publishes no effective date, exact retention period or compliance claim', () => {
    expect(page).not.toContain('چهارده ماه')
    expect(page).not.toContain('تاریخ اجرا')
    expect(page).not.toContain('GDPR')
  })
})

describe('sitemap inclusion', () => {
  it('adds exactly one privacy URL to the existing public sitemap', () => {
    const urls = buildPublicSitemap(SITE_URL, []).map((entry) => entry.url)
    expect(urls.filter((u) => u === `${SITE_URL}/privacy`)).toHaveLength(1)
    expect(urls).toEqual([
      SITE_URL,
      `${SITE_URL}/articles`,
      `${SITE_URL}/contact-us`,
      `${SITE_URL}/privacy`,
    ])
  })

  it('keeps articles after the static public pages', () => {
    const urls = buildPublicSitemap(SITE_URL, [
      { slug: 'example-slug', updated_at: '2026-12-01T00:00:00Z' },
    ]).map((entry) => entry.url)
    expect(urls).toHaveLength(5)
    expect(urls.at(-1)).toBe(`${SITE_URL}/articles/example-slug`)
  })
})

describe('root layout boundary defaults', () => {
  const layout = read('src/app/layout.tsx')

  it('sets consent defaults and the documented GA4 disable flag before any tag', () => {
    expect(layout).toContain('strategy="beforeInteractive"')
    expect(layout).toContain('GA4_DISABLE_PROPERTY')
    expect(layout).toContain('CONSENT_MODE_DEFAULT')
    expect(layout).toContain('isApprovedAnalyticsDeployment')
    expect(layout).toContain('process.env.VERCEL_ENV')
  })

  it('passes the deployment decision to GlobalClient', () => {
    expect(layout).toContain('analyticsDeployment={isApprovedAnalyticsDeployment(')
  })
})

describe('production environment decision is server-side', () => {
  const layout = read('src/app/layout.tsx')
  const clientFiles = [
    'src/components/GlobalClient.tsx',
    'src/components/AnalyticsBoundary.tsx',
    'src/components/ContactInteractionTracker.tsx',
    'src/lib/analytics-boundary.ts',
    'src/lib/consent.ts',
  ]

  it('is made in the root Server Component layout (no use client)', () => {
    expect(layout).not.toContain('"use client"')
    expect(layout).toContain('process.env.VERCEL_ENV')
    expect(layout).toContain('isApprovedAnalyticsDeployment(')
    expect(layout).toContain('analyticsDeployment={isApprovedAnalyticsDeployment(')
  })

  it('passes a serializable decision to the client and never reads VERCEL_ENV there', () => {
    expect(read('src/components/GlobalClient.tsx')).toContain(
      'analyticsDeployment: AnalyticsDeployment',
    )
    expect(read('src/components/GlobalClient.tsx')).toContain(
      '<AnalyticsBoundary deployment={analyticsDeployment} />',
    )
    for (const file of clientFiles) {
      expect(read(file)).not.toContain('process.env.VERCEL_ENV')
    }
  })
})

describe('public navigation privacy link', () => {
  it('is present in the global layout shell', () => {
    expect(read('src/components/GlobalClient.tsx')).toContain('href="/privacy"')
  })
})
