import { describe, it, expect } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { createElement } from 'react'
import ContactPage from '@/app/contact-us/page'
import {
  SITE_TEL_HREF,
  SITE_PHONE_DISPLAY,
  SITE_WHATSAPP_HREF,
} from '@/lib/site'

describe('contact page', () => {
  it('has exactly one Persian H1 and centralized contact links', () => {
    const html = renderToStaticMarkup(createElement(ContactPage))

    expect(html.match(/<h1\b/g)).toHaveLength(1)
    expect(html).toContain('تماس با معماره')
    expect(html).toContain(`href="${SITE_TEL_HREF}"`)
    expect(html).toContain(SITE_PHONE_DISPLAY)
    expect(html).toContain(`href="${SITE_WHATSAPP_HREF}"`)
    expect(html).toContain('تهران')
    expect(html).toContain('۲۴')

    // Each destination appears exactly once, sourced from the centralized constants.
    expect(html.match(/tel:\+989126769048/g)).toHaveLength(1)
    expect(html.match(/https:\/\/wa\.me\/989126769048/g)).toHaveLength(1)
    expect(html).not.toContain('tel:0989126769048')
    expect(html).not.toContain('tel:09126769048')
  })

  it('does not render a form, address or additional business claims', () => {
    const html = renderToStaticMarkup(createElement(ContactPage))
    expect(html).not.toContain('<form')
    expect(html.toLowerCase()).not.toContain('آدرس')
    expect(html.toLowerCase()).not.toContain(' garanti')
    expect(html).not.toContain('ضمانت')
  })
})
