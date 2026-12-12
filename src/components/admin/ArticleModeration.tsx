"use client";

import { useState, useEffect, useMemo } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { ArticleEditor } from "@/components/admin/ArticleEditor";
import { CommentModeration } from "@/components/admin/CommentModeration";
import {
  Plus,
  Edit2,
  Trash2,
  Eye,
  EyeOff,
  MessageCircle,
  Star,
  Search,
  ChevronRight,
  ExternalLink,
  ChevronLeft,
} from "lucide-react";
import toast from "react-hot-toast";
import { invalidateArticlePaths } from "@/actions/revalidate";
import {
  requestArticleLinkValidation,
  articleLinkValidationBlocksPublication,
  type ArticleLinkValidationOutcome,
} from "@/lib/article-link-validation-client";
import ArticleLinkValidationNotice from "./ArticleLinkValidationNotice";

const STATUS_LABELS: Record<string, { label: string; class: string }> = {
  draft: { label: "پیش‌نویس", class: "bg-gray-100 text-gray-700" },
  published: { label: "منتشر شده", class: "bg-green-100 text-green-700" },
  scheduled: { label: "زمان‌بندی شده", class: "bg-yellow-100 text-yellow-700" },
  archived: { label: "بایگانی شده", class: "bg-red-100 text-red-700" },
};

// Database-driven categories (memareh.article_categories): the label map is
// built from the table on mount, so renamed categories show their new titles
// here immediately. Legacy identifiers keep falling back to the raw value.

const ITEMS_PER_PAGE = 10;

export function ArticleModeration({ onBack }: { onBack?: () => void }) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<"list" | "editor" | "comments">(
    "list",
  );
  const [articles, setArticles] = useState<any[]>([]);
  const [editingArticle, setEditingArticle] = useState(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  // Database-driven category labels (memareh.article_categories), refreshed
  // with the article list so renames are reflected immediately.
  const [categoryLabelMap, setCategoryLabelMap] = useState<
    Record<string, string>
  >({});
  const [currentPage, setCurrentPage] = useState(1);
  const [profiles, setProfiles] = useState<Record<string, string>>({});
  const [linkValidation, setLinkValidation] =
    useState<ArticleLinkValidationOutcome | null>(null);
  const [linkValidationArticle, setLinkValidationArticle] = useState<{
    title?: string;
    slug?: string;
  } | null>(null);
  const [stats, setStats] = useState({
    totalArticles: 0,
    publishedCount: 0,
    draftCount: 0,
    pendingComments: 0,
  });
  const supabase = createClient();

  useEffect(() => {
    loadArticles();
    loadStats();
    loadProfiles();
    loadCategoryLabels();
  }, []);

  const loadCategoryLabels = async () => {
    const { data, error } = await supabase
      .from("article_categories")
      .select("id, title")
      .order("display_order", { ascending: true })
      .order("id", { ascending: true });
    if (error || !data) return;
    setCategoryLabelMap(
      Object.fromEntries(data.map((c) => [c.id, c.title])),
    );
  };

  const loadProfiles = async () => {
    const { data } = await supabase.from("profiles").select("id, display_name");
    if (data) {
      setProfiles(Object.fromEntries(data.map((p) => [p.id, p.display_name])));
    }
  };

  const loadArticles = async () => {
    const { data, error } = await supabase
      .from("articles")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) return;
    if (data) setArticles(data);

    // Scheduled articles become published through the DB RPC below. Validate
    // every due scheduled article before that actual transition so invalid
    // internal links cannot slip through the list view.
    const now = new Date();
    const dueScheduled = (data ?? []).filter(
      (article) =>
        article.status === "scheduled" &&
        article.scheduled_at &&
        new Date(article.scheduled_at) <= now,
    );

    for (const article of dueScheduled) {
      setLinkValidationArticle({ title: article.title, slug: article.slug });
      const check = await requestArticleLinkValidation(
        {
          articleId: article.id,
          content: article.content,
          slug: article.slug,
          nextStatus: "published",
        },
        { source: "ArticleModeration" },
      );
      setLinkValidation(check);
      if (articleLinkValidationBlocksPublication(check, "published")) {
        toast.error(
          "انتشار زمان‌بندی‌شده متوقف شد: لینک داخلی نامعتبر پیدا شد.",
        );
        return;
      }
    }

    await supabase.rpc("auto_publish_scheduled");

    if (dueScheduled.length > 0) {
      const publishedIds = new Set(dueScheduled.map((a) => a.id));
      setArticles((prev) =>
        (prev ?? []).map((article) =>
          publishedIds.has(article.id)
            ? { ...article, status: "published" }
            : article,
        ),
      );
    }
  };

  const loadStats = async () => {
    const { count: totalArticles } = await supabase
      .from("articles")
      .select("*", { count: "exact", head: true });

    const { count: publishedCount } = await supabase
      .from("articles")
      .select("*", { count: "exact", head: true })
      .eq("status", "published");

    const { count: draftCount } = await supabase
      .from("articles")
      .select("*", { count: "exact", head: true })
      .eq("status", "draft");

    const { count: pendingComments } = await supabase
      .from("article_comments")
      .select("*", { count: "exact", head: true })
      .eq("status", "pending");

    setStats({
      totalArticles: totalArticles ?? 0,
      publishedCount: publishedCount ?? 0,
      draftCount: draftCount ?? 0,
      pendingComments: pendingComments ?? 0,
    });
  };

  const handleDelete = async (article: any) => {
    if (confirm("آیا از حذف این مقاله اطمینان دارید؟")) {
      await supabase.from("articles").delete().eq("id", article.id);
      const inv = await invalidateArticlePaths({ slug: article.slug });
      loadArticles();
      loadStats();
      if (!inv.ok) {
        toast.error("مقاله حذف شد، اما تازه‌سازی کش عمومی ناموفق بود.");
        console.error("[article-invalidation] delete failed:", inv.error);
      }
    }
  };

  const togglePublishStatus = async (article: any) => {
    const newStatus = article.status === "published" ? "draft" : "published";
    setLinkValidationArticle({ title: article.title, slug: article.slug });

    if (newStatus === "published") {
      setLinkValidation(null);
      const check = await requestArticleLinkValidation(
        {
          articleId: article.id,
          content: article.content,
          slug: article.slug,
          nextStatus: newStatus,
        },
        { source: "ArticleModeration" },
      );
      setLinkValidation(check);
      if (articleLinkValidationBlocksPublication(check, newStatus)) {
        const firstError = check.status === "ok" ? check.errors[0] : null;
        toast.error(
          firstError?.message_fa ??
            "انتشار متوقف شد: اعتبارسنجی لینک‌های داخلی انجام نشد.",
        );
        return;
      }
    }

    await supabase
      .from("articles")
      .update({
        status: newStatus,
        published_at:
          newStatus === "published" ? new Date().toISOString() : null,
      })
      .eq("id", article.id);
    const inv = await invalidateArticlePaths({ slug: article.slug });
    loadArticles();
    loadStats();
    if (!inv.ok) {
      toast.error("وضعیت تغییر کرد، اما تازه‌سازی کش عمومی ناموفق بود.");
      console.error("[article-invalidation] toggle failed:", inv.error);
    }
  };

  const filteredArticles = useMemo(() => {
    let result = articles;

    if (searchTerm) {
      const term = searchTerm.toLowerCase();
      result = result.filter(
        (a) =>
          a.title?.toLowerCase().includes(term) ||
          a.slug?.toLowerCase().includes(term),
      );
    }

    if (statusFilter !== "all") {
      result = result.filter((a) => a.status === statusFilter);
    }

    if (categoryFilter !== "all") {
      result = result.filter((a) => a.category === categoryFilter);
    }

    return result;
  }, [articles, searchTerm, statusFilter, categoryFilter]);

  const totalPages = Math.ceil(filteredArticles.length / ITEMS_PER_PAGE);
  const paginatedArticles = filteredArticles.slice(
    (currentPage - 1) * ITEMS_PER_PAGE,
    currentPage * ITEMS_PER_PAGE,
  );

  const statusCounts = useMemo(() => {
    const counts: Record<string, number> = { all: articles.length };
    articles.forEach((a) => {
      counts[a.status] = (counts[a.status] || 0) + 1;
    });
    return counts;
  }, [articles]);

  return (
    <div className="pt-14 px-4">
      {/* Header */}
      <div className="bg-white rounded-xl shadow-lg p-4 mb-4">
        <div className="flex justify-between items-center mb-4">
          <h1 className="text-2xl font-bold flex items-center gap-3">
            <button
              onClick={() => (onBack ? onBack() : router.push("/admin"))}
              className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
              title="بازگشت به داشبورد"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
            مدیریت مقالات
          </h1>

          <div className="flex gap-2">
            <button
              onClick={() => setActiveTab("list")}
              className={`px-4 py-2 rounded-lg ${activeTab === "list" ? "bg-blue-600 text-white" : "bg-gray-100"}`}
            >
              لیست مقالات
            </button>
            <button
              onClick={() => {
                setEditingArticle(null);
                setActiveTab("editor");
              }}
              className={`px-4 py-2 rounded-lg ${activeTab === "editor" ? "bg-blue-600 text-white" : "bg-gray-100"}`}
            >
              <Plus className="inline w-4 h-4 ml-2" />
              مقاله جدید
            </button>
            <button
              onClick={() => setActiveTab("comments")}
              className={`px-4 py-2 rounded-lg ${activeTab === "comments" ? "bg-blue-600 text-white" : "bg-gray-100"}`}
            >
              <MessageCircle className="inline w-4 h-4 ml-2" />
              مدیریت نظرات
            </button>
          </div>
        </div>

        {/* Stats Cards */}
        <div className="grid grid-cols-4 gap-4">
          <div className="bg-blue-50 p-4 rounded-lg">
            <div className="text-blue-600 text-2xl font-bold">
              {stats.totalArticles}
            </div>
            <div className="text-gray-600">کل مقالات</div>
          </div>
          <div className="bg-green-50 p-4 rounded-lg">
            <div className="text-green-600 text-2xl font-bold">
              {stats.publishedCount}
            </div>
            <div className="text-gray-600">منتشر شده</div>
          </div>
          <div className="bg-gray-50 p-4 rounded-lg">
            <div className="text-gray-600 text-2xl font-bold">
              {stats.draftCount}
            </div>
            <div className="text-gray-600">پیش‌نویس</div>
          </div>
          <button
            onClick={() => setActiveTab("comments")}
            className="bg-yellow-50 p-4 rounded-lg text-right hover:bg-yellow-100 transition-colors"
          >
            <div className="text-yellow-600 text-2xl font-bold flex items-center gap-2">
              <MessageCircle className="w-6 h-6" />
              {stats.pendingComments}
            </div>
            <div className="text-gray-600">نظرات در انتظار تایید</div>
          </button>
        </div>
      </div>

      {/* Content */}
      {activeTab === "list" && (
        <div className="bg-white rounded-xl shadow-lg p-4">
          <ArticleLinkValidationNotice
            outcome={linkValidation}
            articleTitle={linkValidationArticle?.title}
          />

          {/* Filters */}
          <div className="flex flex-wrap gap-4 mb-4">
            <div className="relative flex-1 min-w-50">
              <Search className="absolute right-3 top-3 text-gray-400 w-5 h-5" />
              <input
                type="text"
                placeholder="جستجو در عنوان یا slug..."
                value={searchTerm}
                onChange={(e) => {
                  setSearchTerm(e.target.value);
                  setCurrentPage(1);
                }}
                className="w-full pr-10 pl-4 py-2 border rounded-lg"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="px-4 py-2 border rounded-lg"
            >
              <option value="all">
                همه وضعیت‌ها ({statusCounts.all || 0})
              </option>
              <option value="draft">
                پیش‌نویس ({statusCounts.draft || 0})
              </option>
              <option value="published">
                منتشر شده ({statusCounts.published || 0})
              </option>
              <option value="scheduled">
                زمان‌بندی شده ({statusCounts.scheduled || 0})
              </option>
              <option value="archived">
                بایگانی شده ({statusCounts.archived || 0})
              </option>
            </select>
            <select
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="px-4 py-2 border rounded-lg"
            >
              <option value="all">همه دسته‌بندی‌ها</option>
              {Object.entries(categoryLabelMap).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          {/* Articles Table */}
          <div className="overflow-y-auto max-h-110 rounded-lg border border-gray-100 scrollbar-thin">
            <style>{`
              .scrollbar-thin::-webkit-scrollbar {
                width: 6px;
              }
              .scrollbar-thin::-webkit-scrollbar-track {
                background: #f1f5f9;
                border-radius: 3px;
              }
              .scrollbar-thin::-webkit-scrollbar-thumb {
                background: #cbd5e1;
                border-radius: 3px;
              }
              .scrollbar-thin::-webkit-scrollbar-thumb:hover {
                background: #94a3b8;
              }
            `}</style>
            <table className="w-full">
              <thead>
                <tr className="border-b bg-gray-50 sticky top-0 z-10">
                  <th className="text-right py-3 px-2">عنوان</th>
                  <th className="text-center py-3 px-2">دسته‌بندی</th>
                  <th className="text-center py-3 px-2">نویسنده</th>
                  <th className="text-center py-3 px-2">وضعیت</th>
                  <th className="text-center py-3 px-2">بازدید</th>
                  <th className="text-center py-3 px-2">عملیات</th>
                </tr>
              </thead>
              <tbody>
                {paginatedArticles.length > 0 ? (
                  paginatedArticles.map((article) => (
                    <tr
                      key={article.id}
                      className="border-b hover:bg-blue-50/40 transition-colors"
                    >
                      <td className="py-2.5 px-2">
                        <div>
                          <div className="font-medium text-sm">
                            {article.title}
                          </div>
                          <div className="text-xs text-gray-400 font-mono">
                            {article.slug}
                          </div>
                        </div>
                      </td>
                      <td className="text-center py-2.5 px-2">
                        <span className="px-2 py-0.5 bg-gray-100 rounded text-xs">
                          {categoryLabelMap[article.category] || article.category}
                        </span>
                      </td>
                      <td className="text-center py-2.5 px-2 text-xs">
                        {article.author_name ||
                          profiles[article.author_id] ||
                          "-"}
                      </td>
                      <td className="text-center py-2.5 px-2">
                        <span
                          className={`px-2 py-0.5 rounded text-xs ${STATUS_LABELS[article.status]?.class || "bg-gray-100"}`}
                        >
                          {STATUS_LABELS[article.status]?.label ||
                            article.status}
                        </span>
                      </td>
                      <td className="text-center py-2.5 px-2 text-xs">
                        {article.view_count || 0}
                      </td>
                      <td className="text-center py-2.5 px-2">
                        <div className="flex items-center justify-center gap-1">
                          <button
                            onClick={() => togglePublishStatus(article)}
                            className="p-1.5 hover:bg-gray-100 rounded"
                            title={
                              article.status === "published"
                                ? "برگشت به پیش‌نویس"
                                : "انتشار"
                            }
                          >
                            {article.status === "published" ? (
                              <EyeOff className="w-3.5 h-3.5 text-gray-500" />
                            ) : (
                              <Eye className="w-3.5 h-3.5 text-green-600" />
                            )}
                          </button>
                          {article.status === "published" && (
                            <a
                              href={`/articles/${article.slug}`}
                              target="_blank"
                              className="p-1.5 hover:bg-gray-100 rounded"
                              title="مشاهده مقاله"
                            >
                              <ExternalLink className="w-3.5 h-3.5 text-blue-500" />
                            </a>
                          )}
                          <button
                            onClick={() => {
                              setEditingArticle(article);
                              setActiveTab("editor");
                            }}
                            className="p-1.5 hover:bg-gray-100 rounded"
                            title="ویرایش"
                          >
                            <Edit2 className="w-3.5 h-3.5 text-blue-500" />
                          </button>
                          <button
                            onClick={() => handleDelete(article)}
                            className="p-1.5 hover:bg-gray-100 rounded"
                            title="حذف"
                          >
                            <Trash2 className="w-3.5 h-3.5 text-red-500" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={6} className="text-center py-12 text-gray-500">
                      مقاله‌ای یافت نشد
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between mt-4 pt-4 border-t">
              <span className="text-sm text-gray-600">
                نمایش {(currentPage - 1) * ITEMS_PER_PAGE + 1} تا{" "}
                {Math.min(
                  currentPage * ITEMS_PER_PAGE,
                  filteredArticles.length,
                )}{" "}
                از {filteredArticles.length} مقاله
              </span>
              <div className="flex gap-2">
                <button
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  disabled={currentPage === 1}
                  className="p-2 rounded hover:bg-gray-100 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
                <span className="px-3 py-1 bg-blue-100 text-blue-700 rounded text-sm">
                  {currentPage} / {totalPages}
                </span>
                <button
                  onClick={() =>
                    setCurrentPage((p) => Math.min(totalPages, p + 1))
                  }
                  disabled={currentPage === totalPages}
                  className="p-2 rounded hover:bg-gray-100 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {activeTab === "editor" && (
        <ArticleEditor
          article={editingArticle}
          onSave={() => {
            loadArticles();
            loadStats();
            setActiveTab("list");
          }}
          onCancel={() => setActiveTab("list")}
        />
      )}

      {activeTab === "comments" && <CommentModeration />}
    </div>
  );
}
