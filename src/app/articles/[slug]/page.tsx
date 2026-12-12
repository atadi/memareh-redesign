import { notFound } from "next/navigation";
import { unstable_cache } from "next/cache";
import Image from "next/image";
import { createPublicClient } from "@/lib/supabase/server-public";
import { getSiteUrl } from "@/lib/config";
import { getPublishedArticleSlugs } from "@/lib/articles";
import {
  buildArticleMetadata,
  buildArticleJsonLd,
  buildBreadcrumbJsonLd,
  pickFeaturedImageAlt,
} from "@/lib/seo";
import { CommentSection } from "@/components/articles/CommentSection";
import { RelatedArticles } from "@/components/articles/RelatedArticles";
import { ArticleContent } from "@/components/articles/ArticleContent";

export const revalidate = 300;

export async function generateStaticParams() {
  const slugs = await getPublishedArticleSlugs();
  return slugs.map((a) => ({ slug: a.slug }));
}

const siteUrl = getSiteUrl();

/**
 * Cached article fetch for ISR.
 *
 * Wrapped in `unstable_cache` so that ISR regeneration (every `revalidate`
 * seconds) reuses the cached Supabase result instead of hitting the database on
 * every regeneration. Keyed by slug; `revalidate = 300` mirrors the page's
 * revalidation window, and `tags: ['article']` lets an explicit
 * `revalidateTag('article')` purge it when content changes.
 *
 * Both the page render and `generateMetadata` share this single cached fetch —
 * metadata used to issue its own duplicate Supabase query per regeneration.
 */
const getCachedArticle = unstable_cache(
  async (slug: string) => {
    const supabase = createPublicClient();
    const { data, error } = await supabase
      .from("articles")
      .select("*")
      .eq("slug", slug)
      .eq("status", "published")
      .single();
    if (error) return { data: null, error };
    return { data, error: null };
  },
  // keyParts: must be deterministic; slug is the only variable input.
  ["article-by-slug"],
  { revalidate: 300, tags: ["article"] },
);

/**
 * Editorial related articles for one article, cached server-side.
 *
 * Previously the client fetched this on every article view (an extra
 * Supabase request + skeleton flash after hydration). The same public
 * (anon-key) query now runs inside the ISR render.
 */
const getCachedRelatedArticles = unstable_cache(
  async (articleId: string) => {
    const supabase = createPublicClient();
    const { data, error } = await supabase
      .from("article_related_articles")
      .select(
        `
        position,
        related_article:articles!article_related_articles_related_article_id_fkey(
          id,
          title,
          slug,
          excerpt,
          featured_image,
          view_count,
          reading_time,
          author:profiles(display_name),
          ratings:article_ratings(rating)
        )
      `,
      )
      .eq("article_id", articleId)
      .order("position", { ascending: true });

    if (error) return [];
    return (data ?? [])
      .map((relation: { related_article: unknown }) => {
        const related = Array.isArray(relation.related_article)
          ? relation.related_article[0]
          : relation.related_article;
        return related ?? null;
      })
      .filter((related): related is NonNullable<typeof related> => Boolean(related));
  },
  ["article-related"],
  { revalidate: 300, tags: ["article-related"] },
);

// -----------------------------
// Metadata SEO
// -----------------------------
export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const { data: article } = await getCachedArticle(slug);

  if (!article) {
    return {
      title: "مقاله پیدا نشد | معماره",
      robots: {
        index: false,
        follow: false,
      },
    };
  }

  return buildArticleMetadata(article, siteUrl);
}

// -----------------------------
// Page
// -----------------------------
export default async function ArticlePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  const { data: article, error } = await getCachedArticle(slug);

  if (error || !article) {
    notFound();
  }

  const supabase = createPublicClient();

  const [commentRows, relatedArticles] = await Promise.all([
    supabase
      .from("article_comments")
      .select("*")
      .eq("article_id", article.id)
      .eq("status", "approved")
      .order("created_at", { ascending: false }),
    getCachedRelatedArticles(article.id),
  ]);

  // Resolve comment author names from profiles + admin check.
  // Both extra queries are skipped entirely when no comment has a user id.
  const userIds = [
    ...new Set(
      ((commentRows.data as { user_id?: string }[] | null) ?? [])
        .map((c) => c.user_id)
        .filter((id): id is string => Boolean(id)),
    ),
  ];

  const [profiles, adminCheck] = userIds.length
    ? await Promise.all([
        supabase.from("profiles").select("id, display_name").in("id", userIds),
        supabase.rpc("check_admin_users", { user_ids: userIds }),
      ])
    : [{ data: [] }, { data: [] }];

  const profileMap = Object.fromEntries(
    ((profiles.data as { id: string; display_name: string }[] | null) ?? []).map(
      (p) => [p.id, p],
    ),
  );

  const adminMap = Object.fromEntries(
    ((adminCheck.data as { user_id: string; is_admin: boolean }[] | null) ?? [])
      .filter((a) => a.is_admin)
      .map((a) => [a.user_id, true]),
  );

  const comments = ((commentRows.data as Record<string, unknown>[] | null) ?? []).map(
    (c) => {
      let full_name: string;
      if (c.user_id) {
        full_name =
          profileMap[c.user_id as string]?.display_name ||
          (adminMap[c.user_id as string] ? "گروه معماره" : "کاربر");
      } else {
        full_name = (c.guest_name as string)?.trim() || "کاربر مهمان";
      }

      return {
        id: c.id as string,
        content: c.content as string,
        created_at: c.created_at as string,
        parent_id: (c.parent_id as string | null) ?? undefined,
        user: {
          full_name,
        },
        like_count: 0,
        is_pinned: false,
        replies: [],
      };
    },
  );

  const jsonLd = [
    buildArticleJsonLd(article, siteUrl),
    buildBreadcrumbJsonLd(article, siteUrl),
  ];

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(jsonLd),
        }}
      />

      <article className="min-h-screen bg-gray-50">
        <main className="max-w-4xl mx-auto px-6 py-10 bg-white">
          {article.featured_image && (
            <Image
              src={article.featured_image}
              alt={pickFeaturedImageAlt(article)}
              width={1200}
              height={675}
              sizes="(max-width: 896px) 100vw, 896px"
              loading="eager"
              priority
              className="w-full h-auto rounded-xl mb-8"
            />
          )}

          <h1 className="text-3xl md:text-4xl font-bold text-gray-900 mb-6">
            {article.title}
          </h1>

          <ArticleContent
            content={article.content}
            articleId={article.id}
            customCss={article.custom_css}
            // With a hero image present, every body image is below the LCP.
            lazyImages={Boolean(article.featured_image)}
            normalizeHeadings
          />
        </main>

        <section className="max-w-4xl mx-auto px-6 py-10">
          <RelatedArticles
            articles={relatedArticles}
          />
        </section>

        <section className="max-w-4xl mx-auto px-6 py-10">
          <CommentSection
            articleId={article.id}
            comments={comments}
            allowComments={article.allow_comments ?? true}
          />
        </section>
      </article>
    </>
  );
}
