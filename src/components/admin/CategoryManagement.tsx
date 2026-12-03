"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import toast from "react-hot-toast";
import {
  FolderTree,
  Pencil,
  Plus,
  Trash2,
  X,
  AlertTriangle,
} from "lucide-react";
import { revalidateArticleCategories } from "@/actions/revalidate";

// Admin management for database-driven article categories
// (memareh.article_categories). RLS (memareh.is_admin) enforces the
// authorization server-side; this surface only offers the operations.
//
// Contract enforced here AND by the database:
// - Renaming changes ONLY the display title — the identifier is immutable,
//   so article URLs and category references never change.
// - Deleting is refused (button disabled + explanation) when any article
//   references the category; the articles_category_fk foreign key
//   (ON DELETE RESTRICT) independently rejects it.
// - The virtual "همه مقالات" filter never exists as a database row.

interface CategoryRow {
  id: string;
  title: string;
  display_order: number;
}

/** Persian display label for the DELETE explanation when a category is in use. */
export const CATEGORY_IN_USE_MESSAGE =
  "این دسته‌بندی به یک یا چند مقاله اختصاص داده شده است و قابل حذف نیست.";

/**
 * Stable machine identifier for a new category, derived once from the
 * Persian title (transliterated like the article slug generator) with a
 * random suffix so repeated titles still produce unique ids.
 */
function generateCategoryId(title: string): string {
  const persianToEnglish: Record<string, string> = {
    آ: "a", ا: "a", ب: "b", پ: "p", ت: "t", ث: "s", ج: "j", چ: "ch",
    ح: "h", خ: "kh", د: "d", ذ: "z", ر: "r", ز: "z", ژ: "zh", س: "s",
    ش: "sh", ص: "s", ض: "z", ط: "t", ظ: "z", ع: "a", غ: "gh", ف: "f",
    ق: "gh", ک: "k", گ: "g", ل: "l", م: "m", ن: "n", و: "v", ه: "h",
    ی: "i", ئ: "i", "‌": "-",
  };
  const base = title
    .split("")
    .map((char) => persianToEnglish[char] ?? char)
    .join("")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
  const suffix = Math.random().toString(36).slice(2, 8);
  return base ? `${base}-${suffix}` : `category-${suffix}`;
}

export function CategoryManagement() {
  const supabase = useMemo(() => createClient(), []);
  const [categories, setCategories] = useState<CategoryRow[]>([]);
  const [articleCounts, setArticleCounts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [newTitle, setNewTitle] = useState("");
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<{ id: string; title: string; display_order: number } | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [deleting, setDeleting] = useState<CategoryRow | null>(null);
  const [deletingBusy, setDeletingBusy] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    const [{ data: categoryData, error }, { data: articleData }] = await Promise.all([
      supabase
        .from("article_categories")
        .select("id, title, display_order")
        .order("display_order", { ascending: true })
        .order("id", { ascending: true }),
      supabase.from("articles").select("category"),
    ]);
    if (error) {
      toast.error("بارگذاری دسته‌بندی‌ها ناموفق بود");
      setCategories([]);
    } else {
      setCategories(categoryData ?? []);
    }
    const counts: Record<string, number> = {};
    for (const row of articleData ?? []) {
      const key = (row as { category: string | null }).category;
      if (key) counts[key] = (counts[key] ?? 0) + 1;
    }
    setArticleCounts(counts);
    setLoading(false);
  }, [supabase]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreate = async (event: React.FormEvent) => {
    event.preventDefault();
    const title = newTitle.trim();
    if (!title) {
      toast.error("عنوان دسته‌بندی را وارد کنید");
      return;
    }
    if (categories.some((c) => c.title === title)) {
      toast.error("دسته‌بندی‌ای با این عنوان وجود دارد");
      return;
    }
    setCreating(true);
    const id = generateCategoryId(title);
    const { error } = await supabase
      .from("article_categories")
      .insert({ id, title, display_order: 100 });
    if (error) {
      toast.error(error.message.includes("duplicate")
        ? "دسته‌بندی‌ای با این عنوان وجود دارد"
        : "ایجاد دسته‌بندی ناموفق بود");
    } else {
      const inv = await revalidateArticleCategories();
      if (!inv.ok) console.error("[category-invalidation] failed:", inv.error);
      toast.success("دسته‌بندی ایجاد شد");
      setNewTitle("");
      await loadData();
    }
    setCreating(false);
  };

  const handleSaveEdit = async () => {
    if (!editing) return;
    const title = editing.title.trim();
    if (!title) {
      toast.error("عنوان دسته‌بندی نمی‌تواند خالی باشد");
      return;
    }
    if (categories.some((c) => c.id !== editing.id && c.title === title)) {
      toast.error("دسته‌بندی‌ای با این عنوان وجود دارد");
      return;
    }
    setSavingEdit(true);
    // Only the display title and ordering change — never the identifier.
    const { error } = await supabase
      .from("article_categories")
      .update({ title, display_order: editing.display_order })
      .eq("id", editing.id);
    if (error) {
      toast.error("ذخیره تغییرات ناموفق بود");
    } else {
      const inv = await revalidateArticleCategories();
      if (!inv.ok) console.error("[category-invalidation] failed:", inv.error);
      toast.success("تغییرات ذخیره شد");
      setEditing(null);
      await loadData();
    }
    setSavingEdit(false);
  };

  const handleConfirmDelete = async () => {
    if (!deleting) return;
    setDeletingBusy(true);
    const { error } = await supabase
      .from("article_categories")
      .delete()
      .eq("id", deleting.id);
    if (error) {
      // articles_category_fk (ON DELETE RESTRICT) independently blocks this.
      toast.error(CATEGORY_IN_USE_MESSAGE);
    } else {
      const inv = await revalidateArticleCategories();
      if (!inv.ok) console.error("[category-invalidation] failed:", inv.error);
      toast.success("دسته‌بندی حذف شد");
    }
    setDeleting(null);
    setDeletingBusy(false);
    await loadData();
  };

  return (
    <div className="px-4 py-8 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-gray-800 flex items-center gap-2">
            <FolderTree className="w-6 h-6 text-blue-600" />
            دسته‌بندی مقالات
          </h2>
          <p className="text-gray-500 mt-1 text-sm">
            مدیریت دسته‌بندی‌های مقالات. تغییر نام فقط عنوان نمایشی را تغییر می‌دهد و شناسه دسته‌بندی ثابت می‌ماند.
          </p>
        </div>
      </div>

      {/* Create */}
      <form onSubmit={handleCreate} className="bg-white rounded-xl shadow p-4 flex items-center gap-3">
        <Plus className="w-5 h-5 text-blue-600 shrink-0" />
        <input
          type="text"
          value={newTitle}
          onChange={(event) => setNewTitle(event.target.value)}
          placeholder="عنوان دسته‌بندی جدید"
          maxLength={120}
          className="flex-1 px-4 py-2 border rounded-lg text-sm"
        />
        <button
          type="submit"
          disabled={creating}
          className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-50 transition"
        >
          ایجاد دسته‌بندی
        </button>
      </form>

      {/* List */}
      <div className="bg-white rounded-xl shadow overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-gray-500">در حال بارگذاری…</div>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-gray-600">
              <tr>
                <th className="px-4 py-3 text-right font-medium">عنوان</th>
                <th className="px-4 py-3 text-right font-medium">شناسه</th>
                <th className="px-4 py-3 text-right font-medium">ترتیب نمایش</th>
                <th className="px-4 py-3 text-right font-medium">تعداد مقالات</th>
                <th className="px-4 py-3 text-right font-medium">عملیات</th>
              </tr>
            </thead>
            <tbody>
              {categories.map((category) => {
                const count = articleCounts[category.id] ?? 0;
                const inUse = count > 0;
                return (
                  <tr key={category.id} className="border-t border-gray-100">
                    <td className="px-4 py-3 font-medium text-gray-800">{category.title}</td>
                    <td className="px-4 py-3 text-gray-500 text-xs" dir="ltr">{category.id}</td>
                    <td className="px-4 py-3 text-gray-500">{category.display_order}</td>
                    <td className="px-4 py-3">
                      <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${inUse ? "bg-blue-50 text-blue-700" : "bg-gray-100 text-gray-500"}`}>
                        {count}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => setEditing({ id: category.id, title: category.title, display_order: category.display_order })}
                          className="p-2 text-gray-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition"
                          aria-label={`ویرایش ${category.title}`}
                          title="ویرایش"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => setDeleting(category)}
                          disabled={inUse}
                          className="p-2 text-gray-500 hover:text-red-600 hover:bg-red-50 rounded-lg transition disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:text-gray-500 disabled:hover:bg-transparent"
                          aria-label={`حذف ${category.title}`}
                          title={inUse ? CATEGORY_IN_USE_MESSAGE : "حذف"}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                        {inUse && (
                          <span className="text-xs text-gray-400">{CATEGORY_IN_USE_MESSAGE}</span>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {categories.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-gray-500">
                    دسته‌بندی‌ای وجود ندارد
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        )}
      </div>

      {/* Edit dialog */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" role="dialog" aria-modal="true">
          <div className="bg-white rounded-xl shadow-2xl p-6 w-full max-w-md mx-4">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-gray-900">ویرایش دسته‌بندی</h3>
              <button onClick={() => setEditing(null)} aria-label="بستن" className="p-1 text-gray-400 hover:text-gray-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <label htmlFor="category-title" className="block text-sm font-medium mb-2">
              عنوان
            </label>
            <input
              id="category-title"
              type="text"
              value={editing.title}
              onChange={(event) => setEditing({ ...editing, title: event.target.value })}
              maxLength={120}
              className="w-full px-4 py-2 border rounded-lg text-sm mb-4"
            />
            <label htmlFor="category-order" className="block text-sm font-medium mb-2">
              ترتیب نمایش
            </label>
            <input
              id="category-order"
              type="number"
              min={0}
              value={editing.display_order}
              onChange={(event) => setEditing({ ...editing, display_order: Math.max(0, Number(event.target.value) || 0) })}
              className="w-full px-4 py-2 border rounded-lg text-sm mb-2"
            />
            <p className="text-xs text-gray-400 mb-4" dir="ltr">
              شناسه: {editing.id} (ثابت — با تغییر عنوان عوض نمی‌شود)
            </p>
            <div className="flex justify-end gap-2">
              <button onClick={() => setEditing(null)} className="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-lg text-sm">
                انصراف
              </button>
              <button
                onClick={handleSaveEdit}
                disabled={savingEdit}
                className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-50"
              >
                ذخیره
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete confirmation dialog */}
      {deleting && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" role="dialog" aria-modal="true">
          <div className="bg-white rounded-xl shadow-2xl p-6 w-full max-w-md mx-4">
            <div className="flex items-start gap-3 mb-4">
              <div className="w-10 h-10 rounded-full bg-red-50 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5 text-red-600" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-gray-900">حذف دسته‌بندی</h3>
                <p className="text-sm text-gray-600 mt-1">
                  آیا از حذف دسته‌بندی «{deleting.title}» اطمینان دارید؟ این عمل قابل بازگشت نیست.
                </p>
                {(articleCounts[deleting.id] ?? 0) > 0 && (
                  <p className="text-sm text-red-600 mt-2">{CATEGORY_IN_USE_MESSAGE}</p>
                )}
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button onClick={() => setDeleting(null)} className="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-lg text-sm">
                انصراف
              </button>
              <button
                onClick={handleConfirmDelete}
                disabled={deletingBusy || (articleCounts[deleting.id] ?? 0) > 0}
                className="px-4 py-2 bg-red-600 text-white rounded-lg text-sm font-medium hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                حذف
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
