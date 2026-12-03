// Card-shape definition for public article listings.
//
// The listing must NEVER download article `content` or `custom_css` — a
// `select('*')` shipped every article body to the client inside the RSC
// payload (~5.4 MB of HTML measured in Production). Keep the field list
// minimal and shared between the listing page and the related-articles
// server pipeline.

export interface ArticleCardRow {
  id: string
  title: string
  slug: string
  excerpt: string
  featured_image: string | null
  category: string
  view_count: number
  reading_time: number | null
  published_at: string
  author_name: string | null
}

export const CARD_FIELDS =
  'id, title, slug, excerpt, featured_image, category, view_count, reading_time, published_at, author_name'
