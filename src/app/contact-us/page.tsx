import type { Metadata } from 'next'
import { Clock, MessageCircle, Phone } from 'lucide-react'
import { getSiteUrl } from '@/lib/config'
import { buildContactMetadata } from '@/lib/seo'
import { buildContactStructuredData } from '@/lib/contact-structured-data'
import {
  SITE_AREA_SERVED,
  SITE_PHONE_DISPLAY,
  SITE_TEL_HREF,
  SITE_WHATSAPP_HREF,
} from '@/lib/site'

export const metadata: Metadata = buildContactMetadata(getSiteUrl())

export default function ContactPage() {
  const structuredData = buildContactStructuredData(getSiteUrl())

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
      />

      <main className="min-h-screen bg-gray-50">
        <section className="bg-linear-to-bl from-blue-600 to-blue-800 text-white">
          <div className="container mx-auto px-4 py-14 text-center">
            <span className="inline-flex items-center gap-2 rounded-full bg-white/15 px-4 py-2 text-sm font-medium">
              <Clock className="h-4 w-4" aria-hidden="true" />
              خدمات اضطراری ۲۴ ساعته
            </span>
            <h1 className="mt-6 text-3xl font-bold sm:text-4xl lg:text-5xl">
              تماس با معماره
            </h1>
            <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-white/90 sm:text-lg">
              برای خدمات برقکاری و تاسیسات برقی در {SITE_AREA_SERVED}، در هر ساعت از شبانهروز
              با ما تماس بگیرید یا پیام ارسال کنید.
            </p>
          </div>
        </section>

        <section className="container mx-auto px-4 py-12" aria-label="راههای تماس">
          <div className="mx-auto grid max-w-4xl gap-6 md:grid-cols-2">
            <a
              href={SITE_TEL_HREF}
              className="group flex flex-col items-start gap-4 rounded-2xl border border-blue-100 bg-white p-6 shadow-sm transition-transform hover:-translate-y-1 hover:shadow-md sm:p-8"
            >
              <span className="inline-flex h-12 w-12 items-center justify-center rounded-xl bg-linear-to-br from-yellow-400 to-orange-400 text-white">
                <Phone className="h-6 w-6" aria-hidden="true" />
              </span>
              <h2 className="text-xl font-bold text-gray-900">تماس تلفنی</h2>
              <p className="text-sm leading-relaxed text-gray-600">
                برای درخواست فوری برقکار، با شماره زیر تماس بگیرید.
              </p>
              <span
                dir="ltr"
                className="text-2xl font-bold tracking-tight text-blue-700 sm:text-3xl"
              >
                {SITE_PHONE_DISPLAY}
              </span>
              <span className="mt-auto inline-flex items-center gap-2 text-sm font-semibold text-blue-700">
                تماس فوری
                <Phone className="h-4 w-4 transition-transform group-hover:translate-x-1" aria-hidden="true" />
              </span>
            </a>

            <a
              href={SITE_WHATSAPP_HREF}
              target="_blank"
              rel="noopener noreferrer"
              className="group flex flex-col items-start gap-4 rounded-2xl border border-green-100 bg-white p-6 shadow-sm transition-transform hover:-translate-y-1 hover:shadow-md sm:p-8"
            >
              <span className="inline-flex h-12 w-12 items-center justify-center rounded-xl bg-green-500 text-white">
                <MessageCircle className="h-6 w-6" aria-hidden="true" />
              </span>
              <h2 className="text-xl font-bold text-gray-900">واتساپ</h2>
              <p className="text-sm leading-relaxed text-gray-600">
                جزئیات درخواست خود را برای ما ارسال کنید و در اسرع وقت پاسخ بگیرید.
              </p>
              <span className="text-2xl font-bold tracking-tight text-green-700 sm:text-3xl">
                چت در واتساپ
              </span>
              <span className="mt-auto inline-flex items-center gap-2 text-sm font-semibold text-green-700">
                ارسال پیام
                <MessageCircle className="h-4 w-4 transition-transform group-hover:translate-x-1" aria-hidden="true" />
              </span>
            </a>
          </div>

          <div className="mx-auto mt-8 flex max-w-4xl flex-col gap-4 rounded-2xl bg-white p-6 shadow-sm sm:flex-row sm:items-center sm:gap-6 sm:p-8">
            <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
              <Clock className="h-6 w-6" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-lg font-bold text-gray-900">پوشش خدمات و ساعات پاسخگویی</h2>
              <p className="mt-1 text-sm leading-relaxed text-gray-600">
                خدمات اضطراری ۲۴ ساعته و پاسخگویی شبانهروزی در {SITE_AREA_SERVED}.
              </p>
            </div>
          </div>
        </section>
      </main>
    </>
  )
}
