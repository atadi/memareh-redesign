// Minimal ContactPage + BreadcrumbList JSON-LD for the public /contact-us route.
// References the global Organization/Electrician entity by @id only — the
// entity itself is emitted once by SiteStructuredData on every page.

import { organizationId } from '@/lib/seo'
import { SITE_AREA_SERVED, SITE_PHONE_E164 } from '@/lib/site'

export function buildContactStructuredData(siteUrl: string): Record<string, unknown> {
  const url = `${siteUrl}/contact-us`
  const contactPageId = `${url}#contactpage`
  const breadcrumbId = `${url}#breadcrumb`

  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'ContactPage',
        '@id': contactPageId,
        url,
        name: 'تماس با معماره',
        inLanguage: 'fa-IR',
        telephone: SITE_PHONE_E164,
        areaServed: { '@type': 'City', name: SITE_AREA_SERVED },
        mainEntity: { '@id': organizationId(siteUrl) },
        breadcrumb: { '@id': breadcrumbId },
      },
      {
        '@type': 'BreadcrumbList',
        '@id': breadcrumbId,
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'خانه', item: siteUrl },
          { '@type': 'ListItem', position: 2, name: 'تماس با معماره', item: url },
        ],
      },
    ],
  }
}
