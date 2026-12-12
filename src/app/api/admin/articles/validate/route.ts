import "server-only";
import { NextResponse } from "next/server";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { assertIsAdmin } from "@/lib/admin/guard";
import { buildPublicRedirects } from "@/lib/public-redirects";
import {
  validateArticleLinks,
  ARTICLE_LINK_SITE_URL,
} from "@/lib/article-link-validation";
import { isValidArticleSlug } from "@/lib/article-urls";

const MAX_CONTENT_LENGTH = 1_000_000;

interface ValidationPayload {
  articleId?: string | null;
  content?: unknown;
  slug?: unknown;
  nextStatus?: unknown;
}

/**
 * Protected editorial validation endpoint.
 *
 * This is NOT a bypass-proof database enforcement boundary. It is the
 * publication-time gate used by both supported admin workflows. The browser
 * may supply the next content/slug/status, but never the original content or
 * original status: those are read from Supabase when an article ID is given.
 */
export async function POST(request: Request) {
  try {
    try {
      await assertIsAdmin();
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unauthorized";
      return NextResponse.json({ error: message }, { status: message === "Forbidden" ? 403 : 401 });
    }

    const body = (await request.json().catch(() => ({}))) as ValidationPayload;
    const content = typeof body.content === "string" ? body.content : "";
    const slug = typeof body.slug === "string" ? body.slug : "";
    const nextStatus = typeof body.nextStatus === "string" ? body.nextStatus : "";
    const articleId = typeof body.articleId === "string" && body.articleId ? body.articleId : null;

    if (content.length > MAX_CONTENT_LENGTH) {
      return NextResponse.json(
        { error: "محتوا برای اعتبارسنجی لینک‌ها بسیار بزرگ است." },
        { status: 413 },
      );
    }
    if (!isValidArticleSlug(slug)) {
      return NextResponse.json({ error: "slug مقاله نامعتبر است." }, { status: 400 });
    }
    if (!nextStatus) {
      return NextResponse.json({ error: "وضعیت مقاله نامعتبر است." }, { status: 400 });
    }

    const supabase = createSupabaseAdmin();

    let originalHtml: string | null = null;
    let storedStatus: string | null = null;

    if (articleId) {
      const { data, error } = await supabase
        .from("articles")
        .select("content, status, slug")
        .eq("id", articleId)
        .maybeSingle();

      if (error) {
        return NextResponse.json(
          {
            error: "اعتبارسنجی لینک‌های داخلی موقتاً در دسترس نیست. لطفاً دوباره تلاش کنید.",
            retry: true,
          },
          { status: 503 },
        );
      }
      if (!data) {
        return NextResponse.json({ error: "مقاله موردنظر یافت نشد." }, { status: 404 });
      }
      originalHtml = typeof data.content === "string" ? data.content : null;
      storedStatus = typeof data.status === "string" ? data.status : null;
    }

    const { data: catalogRows, error: catalogError } = await supabase
      .from("articles")
      .select("slug, status");

    if (catalogError) {
      return NextResponse.json(
        {
          error: "اعتبارسنجی لینک‌های داخلی موقتاً در دسترس نیست. لطفاً دوباره تلاش کنید.",
          retry: true,
        },
        { status: 503 },
      );
    }

    const published = (catalogRows ?? [])
      .filter((row) => row.status === "published")
      .map((row) => row.slug);
    const unpublished = (catalogRows ?? [])
      .filter((row) => row.status !== "published")
      .map((row) => row.slug);

    const result = validateArticleLinks({
      html: content,
      originalHtml,
      ownSlug: slug,
      nextStatus,
      catalog: { published, unpublished },
      redirects: buildPublicRedirects(),
      siteUrl: ARTICLE_LINK_SITE_URL,
      isExistingPublished: storedStatus === "published",
    });

    return NextResponse.json(result);
  } catch {
    return NextResponse.json(
      {
        error: "اعتبارسنجی لینک‌های داخلی انجام نشد. لطفاً دوباره تلاش کنید.",
        retry: true,
      },
      { status: 500 },
    );
  }
}
