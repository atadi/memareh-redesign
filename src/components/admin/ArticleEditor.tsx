'use client'

import { useState, useEffect, useRef, useCallback, useMemo } from 'react'
import { useForm } from 'react-hook-form'
import { createClient } from '@/lib/supabase/client'
import { getSiteUrl } from '@/lib/config'
import { articlePublicUrl, isValidArticleSlug } from '@/lib/article-urls'
import { invalidateArticlePaths } from '@/actions/revalidate'
import { uploadFeaturedImage, deleteStorageFile, uploadContentImage, uploadVideoFile } from '@/lib/uploadImage'
import {
  Save,
  X,
  Eye,
  Upload,
  Trash2,
  Check,
  AlertCircle,
  Search,
  Sparkles,
  Calendar,
  Tag,
  Clock,
  FileText,
  User,
  ChevronDown,
  ChevronUp,
  Video,
  Star,
  Loader2,
  FileImage,
} from 'lucide-react'
import { sanitizeHtml } from '@/lib/html-sanitizer'
import {
  requestArticleLinkValidation,
  articleLinkValidationBlocksPublication,
  type ArticleLinkValidationOutcome,
} from '@/lib/article-link-validation-client'
import ArticleLinkValidationNotice from './ArticleLinkValidationNotice'
import {
  sanitizeArticleCss,
  groupArticleCssIssues,
  formatArticleCssIssueLines,
} from '@/lib/article-css'
import {
  analyzeArticleHtml,
  optimizeArticleHtml,
  assertSafeToApply,
  type ArticleOptimizationResult,
  type OptimizerOptions,
  DEFAULT_OPTIMIZER_OPTIONS,
} from '@/lib/article-optimizer'
import toast from 'react-hot-toast'
import { RichTextEditor } from './RichTextEditor'
import { ArticleContent } from '@/components/articles/ArticleContent'
import type { ArticleTag } from '@/types/database.types'
import {
  addEditorialRelatedArticle,
  filterEditorialRelatedCandidates,
  moveEditorialRelatedArticle,
  removeEditorialRelatedArticle,
  MAX_EDITORIAL_RELATED_ARTICLES,
  type EditorialRelatedArticle,
} from '@/lib/editorial-related-articles'

// Category options are database-driven (memareh.article_categories, ordered
// by display_order). They are fetched once per editor session with the
// browser client — RLS lets any authenticated user read them, only admins
// mutate them. The virtual "همه مقالات" filter never exists in the table, so
// it can never appear as a selectable article category.
type CategoryOption = { id: string; title: string }

const slugify = (text: string) => {
  const persianToEnglish: Record<string, string> = {
    'آ': 'a', 'ا': 'a', 'ب': 'b', 'پ': 'p', 'ت': 't', 'ث': 's', 'ج': 'j',
    'چ': 'ch', 'ح': 'h', 'خ': 'kh', 'د': 'd', 'ذ': 'z', 'ر': 'r', 'ز': 'z',
    'ژ': 'zh', 'س': 's', 'ش': 'sh', 'ص': 's', 'ض': 'z', 'ط': 't', 'ظ': 'z',
    'ع': 'a', 'غ': 'gh', 'ف': 'f', 'ق': 'gh', 'ک': 'k', 'گ': 'g', 'ل': 'l',
    'م': 'm', 'ن': 'n', 'و': 'v', 'ه': 'h', 'ی': 'i', 'ئ': 'i',
  }

  return text
    .split('')
    .map(char => persianToEnglish[char] || char)
    .join('')
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
}

interface ArticleEditorProps {
  article?: any
  onSave: () => void
  onCancel: () => void
}

type RelatedArticleSelection = EditorialRelatedArticle

export function ArticleEditor({ article, onSave, onCancel }: ArticleEditorProps) {
  const supabase = useMemo(() => createClient(), [])
  // Canonical production origin from app config — never the browser origin.
  const siteUrl = getSiteUrl()
  const { register, handleSubmit, setValue, watch, trigger } = useForm({
    defaultValues: {
      title: '',
      slug: '',
      excerpt: '',
      // No silent default category: the admin must actively choose one
      // (required validation enforces it before save).
      category: '',
      allow_comments: true,
      status: 'draft',
      meta_title: '',
      meta_description: '',
      meta_keywords: '',
      featured_image_alt: '',
      is_featured: false,
      video_url: '',
      scheduled_at: '',
    }
  })

  const [content, setContent] = useState('')
  const [customCss, setCustomCss] = useState('')
  const [preview, setPreview] = useState(false)
  const [showHtmlCode, setShowHtmlCode] = useState(false)
  const [editorKey, setEditorKey] = useState(0)
  const [saving, setSaving] = useState(false)
  const [linkValidation, setLinkValidation] = useState<ArticleLinkValidationOutcome | null>(null)
  const [activeTab, setActiveTab] = useState<'content' | 'seo' | 'advanced'>('content')

  // Image states
  const [featuredImage, setFeaturedImage] = useState<File | null>(null)
  const [featuredImagePreview, setFeaturedImagePreview] = useState('')
  const [ogImage, setOgImage] = useState<File | null>(null)
  const [ogImagePreview, setOgImagePreview] = useState('')
  const [videoFile, setVideoFile] = useState<File | null>(null)
  const [videoPreview, setVideoPreview] = useState('')
  const [uploadingVideo, setUploadingVideo] = useState(false)
  const [isUploading, setIsUploading] = useState(false)

  // Author & tags
  const [authors, setAuthors] = useState<{ id: string; display_name: string }[]>([])
  const [selectedAuthorId, setSelectedAuthorId] = useState('')
  // Database-driven category options (memareh.article_categories).
  const [categoryOptions, setCategoryOptions] = useState<CategoryOption[]>([])
  const [tags, setTags] = useState<ArticleTag[]>([])
  const [selectedTags, setSelectedTags] = useState<ArticleTag[]>([])
  const [tagSearch, setTagSearch] = useState('')
  const [showTagDropdown, setShowTagDropdown] = useState(false)
  const [selectedRelatedArticles, setSelectedRelatedArticles] = useState<RelatedArticleSelection[]>([])
  const [relatedArticleSearch, setRelatedArticleSearch] = useState('')
  const [relatedArticleCandidates, setRelatedArticleCandidates] = useState<RelatedArticleSelection[]>([])
  const [loadingRelatedArticles, setLoadingRelatedArticles] = useState(false)
  const [slugExists, setSlugExists] = useState(false)
  const [checkingSlug, setCheckingSlug] = useState(false)

  // Optimizer (بهینه‌سازی سئو) workflow state.
  const [optimizerOpen, setOptimizerOpen] = useState(false)
  const [optimizerAnalyzing, setOptimizerAnalyzing] = useState(false)
  const [optimizerResult, setOptimizerResult] = useState<ArticleOptimizationResult | null>(null)
  const [optimizerOptions, setOptimizerOptions] = useState<OptimizerOptions>(DEFAULT_OPTIMIZER_OPTIONS)
  const [optimizerPreHtml, setOptimizerPreHtml] = useState<string>('') // for Undo
  const [optimizerApplyError, setOptimizerApplyError] = useState<string | null>(null)
  const [showGallery, setShowGallery] = useState(false)
  const [galleryImages, setGalleryImages] = useState<string[]>([])
  const [loadingGallery, setLoadingGallery] = useState(false)
  const [showVideoGallery, setShowVideoGallery] = useState(false)
  const [galleryVideos, setGalleryVideos] = useState<string[]>([])
  const [loadingVideoGallery, setLoadingVideoGallery] = useState(false)
  const [showOgGallery, setShowOgGallery] = useState(false)
  const [galleryOgImages, setGalleryOgImages] = useState<string[]>([])
  const [loadingOgGallery, setLoadingOgGallery] = useState(false)
  const [metaKeywords, setMetaKeywords] = useState<string[]>([])
  const [keywordInput, setKeywordInput] = useState('')
  const tagInputRef = useRef<HTMLInputElement>(null)
  const tagSelecting = useRef(false)

  // Load data on mount
  useEffect(() => {
    loadAuthors()
    loadTags()
    loadCategories()
    if (article?.id) {
      loadArticleTags(article.id)
      loadRelatedArticles(article.id)
    } else {
      setSelectedTags([])
      setSelectedRelatedArticles([])
    }
  }, [article?.id])

  const loadArticleTags = async (articleId: string) => {
    const { data: relations } = await supabase
      .from('article_tag_relations')
      .select('tag_id')
      .eq('article_id', articleId)

    let loadedTags: ArticleTag[] = []
    if (relations && relations.length > 0) {
      const tagIds = relations.map(r => r.tag_id)
      const { data: tagData } = await supabase
        .from('article_tags')
        .select('*')
        .in('id', tagIds)
      if (tagData) loadedTags = tagData
    }

    setSelectedTags(loadedTags)
    resetForm(article)
  }

  const loadRelatedArticles = async (articleId: string) => {
    const { data, error } = await supabase
      .from('article_related_articles')
      .select(`
        position,
        related_article:articles!article_related_articles_related_article_id_fkey(
          id,
          title,
          slug,
          category
        )
      `)
      .eq('article_id', articleId)
      .order('position', { ascending: true })

    if (error) {
      toast.error('بارگذاری مقالات مرتبط ناموفق بود')
      console.error('[related-articles] failed to load selections:', error)
      return
    }

    setSelectedRelatedArticles(
      (data ?? [])
        .map((relation) => {
          const related = Array.isArray(relation.related_article)
            ? relation.related_article[0]
            : relation.related_article
          return related as RelatedArticleSelection | null
        })
        .filter((related): related is RelatedArticleSelection => Boolean(related)),
    )
  }

  // ---- Related-article candidate search ------------------------------------
  //
  // The candidate pool is ALL eligible published articles (lightweight fields),
  // fetched once per editor session and filtered locally on every keystroke.
  // Selections must survive query changes, so filtering happens against the
  // cached pool — never against a search-limited request.

  const relatedArticlesCacheRef = useRef<RelatedArticleSelection[] | null>(null)
  const relatedSearchTokenRef = useRef(0)
  const [relatedSearchError, setRelatedSearchError] = useState(false)
  const [relatedRetryTick, setRelatedRetryTick] = useState(0)

  const filterRelatedCandidates = useCallback(
    (pool: RelatedArticleSelection[]) =>
      filterEditorialRelatedCandidates(
        pool,
        article?.id,
        selectedRelatedArticles,
        relatedArticleSearch,
      ),
    [article?.id, selectedRelatedArticles, relatedArticleSearch],
  )

  useEffect(() => {
    if (activeTab !== 'advanced') return

    // Serve from the cached pool synchronously: no request, no stale results.
    if (relatedArticlesCacheRef.current) {
      setRelatedSearchError(false)
      setLoadingRelatedArticles(false)
      setRelatedArticleCandidates(filterRelatedCandidates(relatedArticlesCacheRef.current))
      return
    }

    const token = ++relatedSearchTokenRef.current
    setLoadingRelatedArticles(true)
    setRelatedSearchError(false)
    void (async () => {
      let request = supabase
        .from('articles')
        .select('id, title, slug, category')
        .eq('status', 'published')
        .order('title')
        .limit(1000)

      if (article?.id) request = request.neq('id', article.id)
      const { data, error } = await request

      // Ignore results from a superseded run (stale async guard).
      if (token !== relatedSearchTokenRef.current) return

      if (error) {
        console.error('[related-articles] failed to search:', error)
        setRelatedSearchError(true)
        setRelatedArticleCandidates([])
      } else {
        const pool = (data ?? []) as RelatedArticleSelection[]
        relatedArticlesCacheRef.current = pool
        setRelatedArticleCandidates(filterRelatedCandidates(pool))
      }
      setLoadingRelatedArticles(false)
    })()
  }, [activeTab, filterRelatedCandidates, article?.id, supabase, relatedRetryTick])

  const loadAuthors = async () => {
    const { data } = await supabase
      .from('profiles')
      .select('id, display_name')
      .not('display_name', 'eq', '')
      .order('display_name')
    if (data) setAuthors(data)
  }

  const loadTags = async () => {
    const { data } = await supabase
      .from('article_tags')
      .select('*')
      .order('name')
    if (data) setTags(data)
  }

  // Database-driven categories, ordered by display_order. `all` is only a
  // virtual listing filter and never exists as a row, so it can't leak in.
  const loadCategories = async () => {
    const { data, error } = await supabase
      .from('article_categories')
      .select('id, title')
      .order('display_order', { ascending: true })
      .order('id', { ascending: true })
    if (error) {
      toast.error('بارگذاری دسته‌بندی‌ها ناموفق بود')
      console.error('[article-editor] failed to load categories:', error)
      return
    }
    setCategoryOptions((data ?? []) as CategoryOption[])
  }

  const loadGalleryImages = async () => {
    setLoadingGallery(true)
    const { data } = await supabase.storage
      .from('article-images')
      .list('featured', { limit: 100, sortBy: { column: 'created_at', order: 'desc' } })
    if (data) {
      const urls = data
        .filter(f => f.metadata?.mimetype?.startsWith('image/'))
        .map(f => {
          const { data: { publicUrl } } = supabase.storage
            .from('article-images')
            .getPublicUrl(`featured/${f.name}`)
          return publicUrl
        })
      setGalleryImages(urls)
    }
    setLoadingGallery(false)
  }

  const loadVideoGallery = async () => {
    setLoadingVideoGallery(true)
    const { data } = await supabase.storage
      .from('article-images')
      .list('videos', { limit: 100, sortBy: { column: 'created_at', order: 'desc' } })
    if (data) {
      const urls = data.map(f => {
          const { data: { publicUrl } } = supabase.storage
            .from('article-images')
            .getPublicUrl(`videos/${f.name}`)
          return publicUrl
        })
      setGalleryVideos(urls)
    }
    setLoadingVideoGallery(false)
  }

  const loadOgGallery = async () => {
    setLoadingOgGallery(true)
    const { data } = await supabase.storage
      .from('article-images')
      .list('og', { limit: 100, sortBy: { column: 'created_at', order: 'desc' } })
    if (data) {
      const urls = data
        .filter(f => f.metadata?.mimetype?.startsWith('image/'))
        .map(f => {
          const { data: { publicUrl } } = supabase.storage
            .from('article-images')
            .getPublicUrl(`og/${f.name}`)
          return publicUrl
        })
      setGalleryOgImages(urls)
    }
    setLoadingOgGallery(false)
  }

  const handleVideoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setVideoFile(file)
    const reader = new FileReader()
    reader.onloadend = () => setVideoPreview(reader.result as string)
    reader.readAsDataURL(file)
  }

  const resetForm = (article: any) => {
    setValue('title', article.title || '')
    setValue('slug', article.slug || '')
    setValue('excerpt', article.excerpt || '')
    // Preserve the article's existing category; never auto-reassign it.
    setValue('category', article.category || '')
    setValue('allow_comments', article.allow_comments ?? true)
    setValue('status', article.status || 'draft')
    setValue('meta_title', article.meta_title || '')
    setValue('meta_description', article.meta_description || '')
    setMetaKeywords(article.meta_keywords || [])
    setValue('featured_image_alt', article.featured_image_alt || '')
    setValue('is_featured', article.is_featured || false)
    setValue('video_url', article.video_url || '')
    setValue('scheduled_at', article.scheduled_at || '')
    setContent(article.content || '')
    setCustomCss(article.custom_css || '')
    setFeaturedImagePreview(article.featured_image || '')
    setOgImagePreview(article.og_image || '')
    setVideoPreview(article.video_url || '')
    setSelectedAuthorId(article.author_id || '')
    setEditorKey(prev => prev + 1)
    setPreview(false)
    setShowHtmlCode(false)
    setSaving(false)
    setIsUploading(false)
    setLinkValidation(null)
  }

  const titleValue = watch('title')
  const slugValue = watch('slug')
  const excerptValue = watch('excerpt')
  const metaTitleValue = watch('meta_title')
  const metaDescValue = watch('meta_description')

  // Auto-generate slug
  const lastTitleRef = useRef('')
  const slugifyRef = useRef(slugify)
  useEffect(() => {
    if (article?.id || !titleValue || titleValue === lastTitleRef.current || slugValue) return
    lastTitleRef.current = titleValue

    const generateSlug = async () => {
      const base = slugifyRef.current(titleValue)
      const { data: existing } = await supabase
        .from('articles')
        .select('slug')
        .like('slug', `${base}%`)
        .limit(50)

      let slug = base
      if (existing && existing.length > 0) {
        const usedSlugs = new Set(existing.map(r => r.slug))
        if (usedSlugs.has(slug)) {
          let counter = 1
          while (usedSlugs.has(`${slug}-${counter}`)) counter++
          slug = `${slug}-${counter}`
        }
      }

      setValue('slug', slug)
    }

    generateSlug()
  }, [titleValue, article?.id, slugValue, setValue])

  // Slug uniqueness check
  const checkSlugTimeout = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(() => {
    if (!slugValue || slugValue === article?.slug) {
      setSlugExists(false)
      return
    }
    if (checkSlugTimeout.current) clearTimeout(checkSlugTimeout.current)
    checkSlugTimeout.current = setTimeout(async () => {
      setCheckingSlug(true)
      const { data } = await supabase
        .from('articles')
        .select('id')
        .eq('slug', slugValue)
        .neq('id', article?.id || '')
        .limit(1)
      setSlugExists(data != null && data.length > 0)
      setCheckingSlug(false)
    }, 500)
    return () => { if (checkSlugTimeout.current) clearTimeout(checkSlugTimeout.current) }
  }, [slugValue, article?.id])

  // Word/char count
  const wordCount = content
    ? content.replace(/<[^>]*>/g, '').split(/\s+/).filter(Boolean).length
    : 0
  const charCount = content ? content.replace(/<[^>]*>/g, '').length : 0
  const estimatedReadingTime = Math.max(1, Math.ceil(wordCount / 200))

  // Auto-fill meta fields
  const autoFillMeta = () => {
    if (!metaTitleValue && titleValue) {
      setValue('meta_title', titleValue)
    }
    if (!metaDescValue && excerptValue) {
      setValue('meta_description', excerptValue)
    }
    if (metaKeywords.length === 0 && selectedTags.length > 0) {
      setMetaKeywords(selectedTags.map(t => t.name))
    }
    toast.success('فیلدهای متا تکمیل شدند')
  }

  const handleFeaturedImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    if (!file.type.startsWith('image/')) { toast.error('لطفا یک فایل تصویری انتخاب کنید'); return }
    if (file.size > 5 * 1024 * 1024) { toast.error('حجم تصویر نباید بیشتر از 5 مگابایت باشد'); return }
    setFeaturedImage(file)
    const reader = new FileReader()
    reader.onloadend = () => setFeaturedImagePreview(reader.result as string)
    reader.readAsDataURL(file)
  }

  const handleOgImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    if (!file.type.startsWith('image/')) { toast.error('لطفا یک فایل تصویری انتخاب کنید'); return }
    if (file.size > 5 * 1024 * 1024) { toast.error('حجم تصویر نباید بیشتر از 5 مگابایت باشد'); return }
    setOgImage(file)
    const reader = new FileReader()
    reader.onloadend = () => setOgImagePreview(reader.result as string)
    reader.readAsDataURL(file)
  }

  const handleTagSelect = (tag: ArticleTag) => {
    tagSelecting.current = true
    if (!selectedTags.find(t => t.id === tag.id)) {
      setSelectedTags([...selectedTags, tag])
    }
    setTagSearch('')
    setShowTagDropdown(false)
    tagInputRef.current?.focus()
  }

  const handleTagRemove = (tagId: string) => {
    setSelectedTags(selectedTags.filter(t => t.id !== tagId))
  }

  const handleRelatedArticleSelect = (related: RelatedArticleSelection) => {
    if (selectedRelatedArticles.length >= MAX_EDITORIAL_RELATED_ARTICLES) {
      toast.error('حداکثر ۳ مقاله مرتبط می‌توانید انتخاب کنید')
      return
    }
    setSelectedRelatedArticles(addEditorialRelatedArticle(selectedRelatedArticles, related))
    setRelatedArticleSearch('')
  }

  const handleRelatedArticleRemove = (relatedId: string) => {
    setSelectedRelatedArticles(removeEditorialRelatedArticle(selectedRelatedArticles, relatedId))
  }

  const moveRelatedArticle = (index: number, direction: -1 | 1) => {
    setSelectedRelatedArticles(
      moveEditorialRelatedArticle(selectedRelatedArticles, index, direction),
    )
  }

  const filteredTags = tagSearch.trim()
    ? tags.filter(
        t =>
          t.name.includes(tagSearch.trim()) &&
          !selectedTags.find(st => st.id === t.id)
      )
    : tags.filter(t => !selectedTags.find(st => st.id === t.id))

  const handleSaveWithStatus = async (status: string) => {
    setValue('status', status)
    setTimeout(() => handleSubmit(onSubmitForm)(), 0)
  }

  const onSubmitForm = async (data: any) => {
    if (saving) return
    if (!data.title?.trim()) { toast.error('عنوان مقاله الزامی است'); return }
    if (!data.slug?.trim()) { toast.error('slug مقاله الزامی است'); return }
    if (slugExists) { toast.error('این slug قبلاً استفاده شده است'); return }

    // Local CSS is validated independently of the article HTML. Dangerous CSS
    // is never persisted: the save is aborted and the admin is told why.
    if (customCss.trim()) {
      const cssCheck = sanitizeArticleCss(customCss, article?.id || 'preview')
      if (!cssCheck.ok) {
        setActiveTab('advanced')
        toast.error(`این CSS شامل دستورات غیرمجاز است — ${cssCheck.issues[0]?.message ?? ''}`)
        return
      }
    }

    // Publication-time internal-link validation. Draft saves stay available:
    // the validator returns warnings for drafts and blocking errors for
    // published/scheduled transitions. Content is sanitized first so the exact
    // string that will be saved is what gets validated.
    setLinkValidation(null)
    const safeContent = sanitizeHtml(content)
    const linkCheck = await requestArticleLinkValidation(
      {
        articleId: article?.id || null,
        content: safeContent,
        slug: data.slug,
        nextStatus: data.status,
      },
      { source: 'ArticleEditor' },
    )
    setLinkValidation(linkCheck)

    if (articleLinkValidationBlocksPublication(linkCheck, data.status)) {
      setSaving(false)
      setIsUploading(false)
      const firstError = linkCheck.status === 'ok' ? linkCheck.errors[0] : null
      toast.error(firstError?.message_fa ?? 'انتشار به دلیل لینک‌های داخلی نامعتبر متوقف شد.')
      return
    }
    if (linkCheck.status !== 'ok' && data.status !== 'published') {
      toast(linkCheck.message_fa)
    }

    setSaving(true)
    setIsUploading(true)

    try {
      const { data: { user } } = await supabase.auth.getUser()
      const authorName = authors.find(a => a.id === selectedAuthorId)?.display_name
        || user?.user_metadata?.display_name
        || 'کاربر'
      const authorId = selectedAuthorId || user?.id

      if (data.status === 'published' && !authorId) {
        toast.error('برای انتشار مقاله باید وارد شوید')
        setSaving(false)
        setIsUploading(false)
        return
      }

      let featuredImageUrl = data.featured_image || featuredImagePreview
      let ogImageUrl = data.og_image || ogImagePreview

      if (featuredImage) {
        const toastId = toast.loading('در حال آپلود تصویر شاخص...')
        const { url, error } = await uploadFeaturedImage(featuredImage)
        if (error) { toast.error(error, { id: toastId }); setSaving(false); setIsUploading(false); return }
        if (url) {
          featuredImageUrl = url
          toast.success('تصویر شاخص آپلود شد', { id: toastId })
          if (article?.featured_image && article.featured_image !== url) {
            await deleteStorageFile(article.featured_image)
          }
        }
      }

      if (ogImage) {
        const toastId = toast.loading('در حال آپلود تصویر OG...')
        const { url, error } = await uploadFeaturedImage(ogImage)
        if (error) { toast.error(error, { id: toastId }); setSaving(false); setIsUploading(false); return }
        if (url) {
          ogImageUrl = url
          toast.success('تصویر OG آپلود شد', { id: toastId })
          if (article?.og_image && article.og_image !== url) {
            await deleteStorageFile(article.og_image)
          }
        }
      }

      let videoUrl = data.video_url
      if (videoFile) {
        const toastId = toast.loading('در حال آپلود ویدیو...')
        const { url, error } = await uploadVideoFile(videoFile)
        if (error) { toast.error(error, { id: toastId }); setSaving(false); setIsUploading(false); return }
        if (url) {
          videoUrl = url
          toast.success('ویدیو آپلود شد', { id: toastId })
        }
      }

      // Sync tags: ensure all selected tags exist, then link them
      const tagIds: string[] = []
      for (const tag of selectedTags) {
        let tagId = tag.id
        if (!tagId || tagId.startsWith('new_')) {
          const slug = slugify(tag.name)
          const { data: existing } = await supabase
            .from('article_tags')
            .select('id')
            .eq('slug', slug)
            .maybeSingle()
          if (existing) {
            tagId = existing.id
          } else {
            const { data: created } = await supabase
              .from('article_tags')
              .insert({ name: tag.name, slug })
              .select('id')
              .single()
            if (created) tagId = created.id
          }
        }
        if (tagId) tagIds.push(tagId)
      }

      const articleData = {
        title: data.title,
        slug: data.slug,
        excerpt: data.excerpt,
        category: data.category,
        content: sanitizeHtml(content),
        custom_css: customCss.trim() ? customCss : null,
        featured_image: featuredImageUrl,
        featured_image_alt: data.featured_image_alt,
        og_image: ogImageUrl,
        video_url: videoUrl,
        meta_title: data.meta_title,
        meta_description: data.meta_description,
        meta_keywords: metaKeywords,
        allow_comments: data.allow_comments,
        status: data.status,
        is_featured: data.is_featured,
        author_id: authorId,
        author_name: authorName,
        reading_time: estimatedReadingTime,
        scheduled_at: data.status === 'scheduled' && data.scheduled_at
          ? new Date(data.scheduled_at).toISOString()
          : null,
        published_at: data.status === 'published'
          ? (article?.published_at || new Date().toISOString())
          : null,
      }

      let articleId = article?.id

      if (articleId) {
        const { error } = await supabase
          .from('articles')
          .update(articleData)
          .eq('id', articleId)
        if (error) { toast.error(`خطا: ${error.message}`); setSaving(false); setIsUploading(false); return }
      } else {
        const { data: inserted, error } = await supabase
          .from('articles')
          .insert(articleData)
          .select('id')
          .single()
        if (error) { toast.error(`خطا: ${error.message}`); setSaving(false); setIsUploading(false); return }
        articleId = inserted.id
      }

      // Sync tag relations
      if (articleId) {
        const { data: oldRelations } = await supabase
          .from('article_tag_relations')
          .select('tag_id')
          .eq('article_id', articleId)
        const oldTagIds: string[] = (oldRelations || []).map(r => r.tag_id)

        await supabase.from('article_tag_relations').delete().eq('article_id', articleId)
        if (tagIds.length > 0) {
          await supabase.from('article_tag_relations').insert(
            tagIds.map(tagId => ({ article_id: articleId, tag_id: tagId }))
          )
        }

        // Clean up tags no longer used by any article
        const removedTagIds = oldTagIds.filter(id => !tagIds.includes(id))
        for (const removedId of removedTagIds) {
          const { data: remaining } = await supabase
            .from('article_tag_relations')
            .select('id')
            .eq('tag_id', removedId)
            .limit(1)
          if (!remaining || remaining.length === 0) {
            await supabase.from('article_tags').delete().eq('id', removedId)
          }
        }
      }

      if (articleId) {
        const { error: removeRelatedError } = await supabase
          .from('article_related_articles')
          .delete()
          .eq('article_id', articleId)

        if (removeRelatedError) {
          toast.error('مقاله ذخیره شد، اما مقالات مرتبط بروزرسانی نشدند')
          console.error('[related-articles] failed to clear relations:', removeRelatedError)
          return
        }

        if (selectedRelatedArticles.length > 0) {
          const { error: insertRelatedError } = await supabase
            .from('article_related_articles')
            .insert(
              selectedRelatedArticles.map((related, index) => ({
                article_id: articleId,
                related_article_id: related.id,
                position: index + 1,
              })),
            )

          if (insertRelatedError) {
            toast.error('مقاله ذخیره شد، اما مقالات مرتبط بروزرسانی نشدند')
            console.error('[related-articles] failed to insert relations:', insertRelatedError)
            return
          }
        }
      }

      toast.success(article?.id ? 'مقاله با موفقیت بروزرسانی شد' : 'مقاله با موفقیت ایجاد شد')
      // Await cache invalidation BEFORE unmounting the editor (onSave switches tab),
      // so the Server Action completes. If invalidation fails, tell the admin instead of
      // pretending the publish fully succeeded.
      const inv = await invalidateArticlePaths({ slug: data.slug, oldSlug: article?.slug })
      onSave()
      if (!inv.ok) {
        toast.error('مقاله ذخیره شد، اما تازه‌سازی کش عمومی ناموفق بود.')
        console.error('[article-invalidation] failed:', inv.error)
      }
    } catch (err) {
      toast.error('خطای غیرمنتظره')
    } finally {
      setSaving(false)
      setIsUploading(false)
    }
  }

  // Live validation feedback for the Local CSS editor. Uses the same validator
  // the save path and the render path use, so what the admin sees is authoritative.
  const customCssIssues = useMemo(() => {
    if (!customCss.trim()) return []
    return sanitizeArticleCss(customCss, article?.id || 'preview').issues
  }, [customCss, article?.id])

  // Group repeated problem types so a long stylesheet produces a short summary
  // instead of a wall of near-identical red lines. Line numbers are preserved.
  const groupedCssIssues = useMemo(
    () => groupArticleCssIssues(customCssIssues),
    [customCssIssues],
  )

  // ---- Optimizer (بهینه‌سازی سئو) ----
  // Stage 1: Analyze — purely read-only over current content + SEO metadata.
  const runOptimizeAnalyze = useCallback(() => {
    setOptimizerAnalyzing(true)
    setOptimizerApplyError(null)
    // Defer so the UI can show the "در حال بررسی" state before the sync work.
    setTimeout(() => {
      try {
        const result = optimizeArticleHtml(content, optimizerOptions, {
          meta_title: watch('meta_title'),
          meta_description: watch('meta_description'),
          meta_keywords: watch('meta_keywords'),
          og_image: article?.og_image ?? null,
          featured_image_alt: watch('featured_image_alt'),
        })
        setOptimizerResult(result)
        setOptimizerOpen(true)
      } catch (e: any) {
        toast.error('خطا در تحلیل مقاله')
      } finally {
        setOptimizerAnalyzing(false)
      }
    }, 10)
  }, [content, optimizerOptions, watch, article?.og_image])

  // Stage 2 handled by preview; Stage 3: Apply — update ONLY the unsaved buffer.
  const applyOptimization = useCallback(() => {
    if (!optimizerResult) return
    setOptimizerApplyError(null)
    try {
      assertSafeToApply(optimizerResult)
      setOptimizerPreHtml(content) // snapshot for Undo
      setContent(optimizerResult.sanitizedHtml)
      toast.success('بهینه‌سازی اعمال شد (هنوز ذخیره نشده است — دکمهٔ ذخیره را بزنید)')
      setOptimizerOpen(false)
      setOptimizerResult(null)
    } catch (e: any) {
      setOptimizerApplyError(e?.message ?? 'بهینه‌سازی متوقف شد.')
    }
  }, [optimizerResult, content])

  const undoOptimization = useCallback(() => {
    if (optimizerPreHtml) {
      setContent(optimizerPreHtml)
      setOptimizerPreHtml('')
      toast('بازگردانی به نسخهٔ قبل از بهینه‌سازی')
    }
  }, [optimizerPreHtml])

  const previewSlug = isValidArticleSlug(slugValue) ? slugValue : 'your-slug'
  const articlePreviewUrl = articlePublicUrl(siteUrl, previewSlug)
  const seoPreviewTitle = metaTitleValue || titleValue || 'عنوان مقاله'
  const seoPreviewDesc = metaDescValue || excerptValue || ''

  const uploadedImageUploader = (id: string, preview: string, onChange: (e: React.ChangeEvent<HTMLInputElement>) => void, onRemove: () => void) => (
    <div>
      <label htmlFor={id} className="flex items-center justify-center w-full px-4 py-3 border-2 border-dashed border-gray-300 rounded-lg cursor-pointer hover:border-blue-500 hover:bg-blue-50 transition-colors">
        <div className="flex flex-col items-center">
          <Upload className="w-6 h-6 text-gray-400 mb-1" />
          <span className="text-sm text-gray-600">انتخاب تصویر</span>
          <span className="text-xs text-gray-400 mt-1">حداکثر 5 مگابایت</span>
        </div>
        <input id={id} type="file" accept="image/*" onChange={onChange} className="hidden" disabled={isUploading} />
      </label>
      {preview && (
        <div className="relative mt-3">
          <img src={preview} alt="" className="w-full h-auto rounded-lg border-2 border-gray-200" />
          <button type="button" onClick={onRemove} className="absolute top-2 right-2 p-2 bg-red-600 text-white rounded-full hover:bg-red-700 shadow-lg" title="حذف">
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  )

  const inputClasses = "w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
  const labelClasses = "block text-sm font-medium mb-2"
  const errorClasses = "text-xs text-red-600 mt-1"

  return (
    <form onSubmit={handleSubmit(onSubmitForm)} className="px-4 py-2">
      {/* Header */}
      <div className="flex items-center justify-between mb-6 pb-4 border-b">
        <h2 className="text-2xl font-bold">{article?.id ? 'ویرایش مقاله' : 'مقاله جدید'}</h2>
        <div className="flex gap-2">
          <button type="button" onClick={() => setPreview(!preview)} className="px-4 py-2 bg-gray-100 rounded-lg hover:bg-gray-200 flex items-center gap-2">
            <Eye className="w-4 h-4" />
            {preview ? 'ویرایش' : 'پیش‌نمایش'}
          </button>
          <button type="button" onClick={runOptimizeAnalyze} disabled={optimizerAnalyzing || saving || isUploading}
            className="px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
            title="تحلیل و پیشنهاد بهینه‌سازی ساختاری و سئو بدون تغییر متن">
            <Sparkles className="w-4 h-4" />
            {optimizerAnalyzing ? 'در حال بررسی...' : 'بهینه‌سازی سئو'}
          </button>
          <button type="button" onClick={() => handleSaveWithStatus('draft')} disabled={saving || isUploading}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2">
            <Save className="w-4 h-4" />
            {saving ? 'در حال ذخیره...' : 'ذخیره پیش‌نویس'}
          </button>
          <button type="button" onClick={() => handleSaveWithStatus('published')} disabled={saving || isUploading}
            className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2">
            <Loader2 className={`w-4 h-4 ${saving ? 'animate-spin' : ''}`} />
            {saving ? 'در حال انتشار...' : 'انتشار'}
          </button>
          <button type="button" onClick={onCancel} className="px-4 py-2 bg-gray-100 rounded-lg hover:bg-gray-200">
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <ArticleLinkValidationNotice outcome={linkValidation} />

      {/* Tabs */}
      <div className="flex gap-1 mb-6 border-b">
        {[
          { id: 'content', label: 'محتوا', icon: FileText },
          { id: 'seo', label: 'SEO', icon: Search },
          { id: 'advanced', label: 'پیشرفته', icon: Settings },
        ].map(tab => {
          const Icon = tab.icon
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as any)}
              className={`px-4 py-2 text-sm font-medium border-b-2 -mb-px transition-colors ${
                activeTab === tab.id
                  ? 'border-blue-600 text-blue-600'
                  : 'border-transparent text-gray-500 hover:text-gray-700'
              }`}
            >
              <Icon className="w-4 h-4 inline ml-1.5" />
              {tab.label}
            </button>
          )
        })}
      </div>

      {/* ================ OPTIMIZER (بهینه‌سازی سئو) ================ */}
      {optimizerOpen && optimizerResult && (
        <div className="mb-6 p-4 border border-indigo-200 bg-indigo-50 rounded-lg space-y-4" dir="rtl">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-indigo-900 flex items-center gap-2">
              <Sparkles className="w-4 h-4" /> بررسی بهینه‌سازی سئو
            </h3>
            <span className="text-sm text-indigo-700">
              امتیاز داخلی بهینه‌سازی: {optimizerResult.structuralScore}/100
              {optimizerResult.meta.findings.length > 0 && ` · متاداده: ${optimizerResult.meta.score}/100`}
            </span>
          </div>

          {optimizerApplyError && (
            <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded p-2">
              {optimizerApplyError}
            </div>
          )}

          {/* Options — high-confidence toggles default on; medium opt-in. */}
          <div className="flex flex-wrap gap-3 text-sm">
            {([
              ['fixStructure', 'رفع ساختار عنوان‌ها', true],
              ['fixLinks', 'یکسان‌سازی لینک‌های داخلی', true],
              ['fixInlineStyles', 'حذف استایل‌های inline', true],
              ['fixTables', 'جدول معنایی', true],
              ['fixStrayMarkup', 'حذف نشانه‌های اضافی', true],
              ['enhanceStructure', 'بهبود ساختار یافته (متوسط اطمینان)', false],
            ] as const).map(([key, label]) => (
              <label key={key} className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={(optimizerOptions as any)[key]}
                  onChange={(e) => setOptimizerOptions((o) => ({ ...o, [key]: e.target.checked }))}
                  className="rounded"
                />
                {label}
              </label>
            ))}
          </div>

          <button type="button" onClick={runOptimizeAnalyze} disabled={optimizerAnalyzing}
            className="text-xs px-2 py-1 bg-indigo-100 text-indigo-700 rounded hover:bg-indigo-200 disabled:opacity-50">
            {optimizerAnalyzing ? 'در حال بررسی...' : 'بازتحلیل با تنظیمات جدید'}
          </button>

          {/* Findings */}
          {optimizerResult.findings.length === 0 && optimizerResult.meta.findings.length === 0 ? (
            <p className="text-sm text-green-700">مشکلی ساختاری یافت نشد — مقاله از نظر الگوی طراحی مقاله بهینه است.</p>
          ) : (
            <div className="space-y-2">
              <p className="text-sm font-medium">مشکلات پیدا شده:</p>
              {optimizerResult.findings.map((f, i) => (
                <div key={`f${i}`} className="text-sm bg-white border border-indigo-100 rounded p-2">
                  <span className={`inline-block px-1.5 py-0.5 rounded text-xs ml-2 ${(f.severity === 'high' ? 'bg-red-100 text-red-700' : f.severity === 'medium' ? 'bg-amber-100 text-amber-700' : 'bg-gray-100 text-gray-600')}`}>
                    {f.confidence === 'high' ? 'بالا' : f.confidence === 'medium' ? 'متوسط' : 'پایین'}
                  </span>
                  {f.message}
                </div>
              ))}
              {optimizerResult.meta.findings.length > 0 && (
                <div className="text-sm bg-white border border-indigo-100 rounded p-2 space-y-1">
                  <p className="font-medium">تحلیل متاداده (فقط پیشنهاد، تغییر خودکار نمی‌یابد):</p>
                  {optimizerResult.meta.findings.map((f, i) => (
                    <div key={`m${i}`}>{f.message}</div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Before / After preview using the shared ArticleContent renderer. */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <p className="text-xs font-medium mb-1 text-gray-600">پیش‌نمایش فعلی</p>
              <ArticleContent content={optimizerResult.originalHtml} />
            </div>
            <div>
              <p className="text-xs font-medium mb-1 text-gray-600">پیش‌نمایش بهینه‌شده</p>
              <ArticleContent content={optimizerResult.sanitizedHtml} />
            </div>
          </div>

          <div className="flex gap-2 pt-2">
            <button type="button" onClick={applyOptimization}
              className="px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 flex items-center gap-2">
              <Check className="w-4 h-4" /> اعمال بهینه‌سازی
            </button>
            <button type="button" onClick={() => { setOptimizerOpen(false); setOptimizerResult(null) }}
              className="px-4 py-2 bg-gray-100 rounded-lg hover:bg-gray-200">
              لغو
            </button>
          </div>
          <p className="text-xs text-indigo-700">
            اعمال فقط بافر ذخیره‌نشدهٔ محتوا را تغییر می‌دهد. برای ثبت در پایگاه داده، دکمهٔ «ذخیره» را بزنید.
            {optimizerPreHtml && (
              <button type="button" onClick={undoOptimization} className="mr-3 underline">بازگردانی به نسخهٔ قبل</button>
            )}
          </p>
        </div>
      )}

      {/* ================ TAB: CONTENT ================ */}
      {activeTab === 'content' && (
        <div className="space-y-4">
          <div className="space-y-4">
            {/* Title */}
            <div>
              <label className={labelClasses}>عنوان مقاله *</label>
              <input type="text" {...register('title', { required: true })}
                className={inputClasses} placeholder="عنوان مقاله را وارد کنید..." />
            </div>

            {/* Slug */}
            <div>
              <label className={labelClasses}>Slug (آدرس اینترنتی)</label>
              <div className="relative">
                <input type="text" {...register('slug', { required: true })}
                  className={`${inputClasses} font-mono text-sm ${slugExists ? 'border-red-500' : ''}`}
                  placeholder="article-url-slug" />
                <div className="absolute left-3 top-1/2 -translate-y-1/2">
                  {checkingSlug ? (
                    <Loader2 className="w-4 h-4 text-gray-400 animate-spin" />
                  ) : slugExists ? (
                    <AlertCircle className="w-4 h-4 text-red-500" />
                  ) : slugValue && !slugExists ? (
                    <Check className="w-4 h-4 text-green-500" />
                  ) : null}
                </div>
              </div>
              {slugExists && <p className={errorClasses}>این slug قبلاً استفاده شده است</p>}
              {article?.status === 'published' && (
                <p className="text-xs text-amber-700 mt-1">
                  تغییر نامک، آدرس عمومی مقاله را تغییر میدهد و ممکن است روی لینکهای قبلی و سئو اثر بگذارد.
                </p>
              )}
              <p className="text-xs text-gray-500 mt-1" dir="ltr">
                {articlePreviewUrl}
              </p>
            </div>

            {/* Author + Category row */}
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className={labelClasses}>نویسنده</label>
                <div className="relative">
                  <User className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                  <select value={selectedAuthorId} onChange={(e) => setSelectedAuthorId(e.target.value)}
                    className={`${inputClasses} pr-10`}>
                    <option value="">نویسنده پیش‌فرض (من)</option>
                    {authors.map(a => (
                      <option key={a.id} value={a.id}>{a.display_name}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className={labelClasses}>دسته‌بندی *</label>
                <select {...register('category', { required: true })} className={inputClasses}>
                  <option value="">انتخاب دسته‌بندی…</option>
                  {categoryOptions.map(c => (
                    <option key={c.id} value={c.id}>{c.title}</option>
                  ))}
                </select>
              </div>
            </div>

            {/* Tags */}
            <div>
              <label className={labelClasses}>برچسب‌ها</label>
              <div className="relative">
                <div className="flex flex-wrap gap-1.5 p-2 border rounded-lg min-h-[42px] bg-white cursor-text"
                  onClick={() => tagInputRef.current?.focus()}>
                  {selectedTags.map(tag => (
                    <span key={tag.id || tag.name} className="inline-flex items-center gap-1 px-2.5 py-1 bg-blue-100 text-blue-700 rounded-full text-sm">
                      <Tag className="w-3 h-3" />
                      {tag.name}
                      <button type="button" onClick={() => handleTagRemove(tag.id)} className="hover:text-red-600">
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                  <input
                    ref={tagInputRef}
                    type="text"
                    value={tagSearch}
                    onChange={(e) => { setTagSearch(e.target.value); setShowTagDropdown(true) }}
                    onFocus={() => {
                      if (tagSelecting.current) { tagSelecting.current = false; return }
                      setShowTagDropdown(true)
                    }}
                    className="flex-1 min-w-[120px] outline-none text-sm border-0 p-0"
                    placeholder={selectedTags.length === 0 ? 'جستجو یا ایجاد برچسب...' : ''}
                  />
                </div>
                {showTagDropdown && (
                  <div className="absolute top-full right-0 left-0 mt-1 bg-white border rounded-lg shadow-lg z-50 max-h-96 overflow-y-auto">
                    {filteredTags.map(tag => (
                      <button type="button" key={tag.id} onClick={() => handleTagSelect(tag)}
                        className="w-full text-right px-3 py-2 text-sm hover:bg-gray-100 flex items-center gap-2">
                        <Tag className="w-3 h-3 text-gray-400" />
                        {tag.name}
                      </button>
                    ))}
                    {tagSearch.trim() && (
                      <button type="button" onClick={() => handleTagSelect({ id: `new_${Date.now()}`, name: tagSearch.trim(), slug: slugify(tagSearch.trim()), created_at: null })}
                        className="w-full text-right px-3 py-2 text-sm text-blue-600 hover:bg-blue-50 flex items-center gap-2">
                        <Sparkles className="w-3 h-3" />
                        ایجاد "{tagSearch.trim()}"
                      </button>
                    )}
                    {filteredTags.length === 0 && !tagSearch.trim() && (
                      <div className="px-3 py-2 text-sm text-gray-500">برچسبی یافت نشد</div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Excerpt */}
            <div>
              <div className="flex justify-between items-center mb-2">
                <label className={labelClasses}>خلاصه مقاله *</label>
                <span className="text-xs text-gray-400">{excerptValue?.length || 0} / 1000</span>
              </div>
              <textarea {...register('excerpt', { required: true })}
                rows={6} maxLength={1000}
                className={inputClasses} placeholder="خلاصه‌ای از مقاله..." />
            </div>
          </div>

          {/* Sidebar items as horizontal cards */}
          <div className="grid grid-cols-3 gap-4">
            {/* Featured Image */}
            <div className="border rounded-lg p-4 bg-gray-50">
              <div className="flex items-center justify-between mb-2">
                <label className="block text-sm font-medium">تصویر شاخص</label>
                <button type="button" onClick={() => { loadGalleryImages(); setShowGallery(true) }}
                  className="text-xs px-2 py-1 bg-blue-100 text-blue-700 rounded hover:bg-blue-200 flex items-center gap-1">
                  <FileImage className="w-3 h-3" />
                  گالری
                </button>
              </div>
              {uploadedImageUploader('featured-image-input', featuredImagePreview, handleFeaturedImageChange, () => {
                setFeaturedImage(null); setFeaturedImagePreview('')
              })}
              <div className="mt-3">
                <input type="url" value={featuredImagePreview} onChange={(e) => setFeaturedImagePreview(e.target.value)}
                  className="w-full px-3 py-2 border rounded-lg text-sm" placeholder="یا URL تصویر را وارد کنید..."
                  disabled={!!featuredImage} />
              </div>
              <div className="mt-2">
                <input type="text" {...register('featured_image_alt')}
                  className="w-full px-3 py-2 border rounded-lg text-sm"
                  placeholder="متن جایگزین (alt) برای تصویر" />
              </div>
            </div>

            {/* Gallery Modal */}
            {showGallery && (
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50" onClick={() => setShowGallery(false)}>
                <div className="bg-white rounded-2xl shadow-2xl w-full max-w-3xl max-h-[80vh] overflow-hidden" onClick={e => e.stopPropagation()}>
                  <div className="flex items-center justify-between p-4 border-b">
                    <h3 className="font-bold text-lg">گالری تصاویر</h3>
                    <button type="button" onClick={() => setShowGallery(false)} className="p-1 hover:bg-gray-100 rounded-lg">
                      <X className="w-5 h-5" />
                    </button>
                  </div>
                  <div className="p-4 overflow-y-auto max-h-[60vh]">
                    {loadingGallery ? (
                      <div className="flex items-center justify-center py-20">
                        <Loader2 className="w-8 h-8 text-blue-600 animate-spin" />
                      </div>
                    ) : galleryImages.length === 0 ? (
                      <div className="text-center py-20 text-gray-400">
                        <FileImage className="w-16 h-16 mx-auto mb-4 opacity-50" />
                        <p>تصویری یافت نشد</p>
                      </div>
                    ) : (
                      <div className="grid grid-cols-4 gap-3">
                        {galleryImages.map((url, i) => (
                          <button
                            key={i}
                            type="button"
                            onClick={() => { setFeaturedImagePreview(url); setFeaturedImage(null); setShowGallery(false) }}
                            className={`relative aspect-video rounded-lg overflow-hidden border-2 hover:border-blue-500 transition-colors ${
                              featuredImagePreview === url ? 'border-blue-500' : 'border-gray-200'
                            }`}
                          >
                            <img src={url} alt="" className="w-full h-full object-cover" />
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Video */}
            <div className="border rounded-lg p-4 bg-gray-50">
              <div className="flex items-center justify-between mb-2">
                <label className="block text-sm font-medium"><Video className="w-4 h-4 inline ml-1" />ویدیو</label>
                <button type="button" onClick={() => { loadVideoGallery(); setShowVideoGallery(true) }}
                  className="text-xs px-2 py-1 bg-blue-100 text-blue-700 rounded hover:bg-blue-200 flex items-center gap-1">
                  <FileImage className="w-3 h-3" />
                  گالری
                </button>
              </div>
              <label className="flex items-center justify-center w-full px-4 py-2 border-2 border-dashed border-gray-300 rounded-lg cursor-pointer hover:border-blue-500 hover:bg-blue-50 transition-colors text-sm text-gray-500">
                <Upload className="w-4 h-4 ml-2" />
                {videoFile ? videoFile.name : 'آپلود ویدیو'}
                <input type="file" accept="video/*" onChange={handleVideoChange} className="hidden" disabled={uploadingVideo} />
              </label>
              {videoPreview && (
                <div className="mt-2 relative">
                  <video src={videoPreview} className="w-full rounded-lg border max-h-32" controls />
                  <button type="button" onClick={() => { setVideoFile(null); setVideoPreview('') }}
                    className="absolute top-1 right-1 p-1 bg-red-600 text-white rounded-full hover:bg-red-700">
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              )}
              <div className="mt-2">
                <input type="url" {...register('video_url')}
                  className="w-full px-3 py-2 border rounded-lg text-sm" placeholder="https://youtube.com/..."
                  disabled={!!videoFile} />
              </div>
            </div>

            {/* Video Gallery Modal */}
            {showVideoGallery && (
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50" onClick={() => setShowVideoGallery(false)}>
                <div className="bg-white rounded-2xl shadow-2xl w-full max-w-3xl max-h-[80vh] overflow-hidden" onClick={e => e.stopPropagation()}>
                  <div className="flex items-center justify-between p-4 border-b">
                    <h3 className="font-bold text-lg">گالری ویدیوها</h3>
                    <button type="button" onClick={() => setShowVideoGallery(false)} className="p-1 hover:bg-gray-100 rounded-lg">
                      <X className="w-5 h-5" />
                    </button>
                  </div>
                  <div className="p-4 overflow-y-auto max-h-[60vh]">
                    {loadingVideoGallery ? (
                      <div className="flex items-center justify-center py-20">
                        <Loader2 className="w-8 h-8 text-blue-600 animate-spin" />
                      </div>
                    ) : galleryVideos.length === 0 ? (
                      <div className="text-center py-20 text-gray-400">
                        <Video className="w-16 h-16 mx-auto mb-4 opacity-50" />
                        <p>ویدیویی یافت نشد</p>
                      </div>
                    ) : (
                      <div className="grid grid-cols-3 gap-3">
                        {galleryVideos.map((url, i) => (
                          <button
                            key={i}
                            type="button"
                            onClick={() => { setValue('video_url', url); setShowVideoGallery(false) }}
                            className="relative aspect-video rounded-lg overflow-hidden border-2 hover:border-blue-500 transition-colors bg-gray-900"
                          >
                            <video src={url} className="w-full h-full object-cover" preload="metadata" />
                            <div className="absolute inset-0 flex items-center justify-center">
                              <Video className="w-8 h-8 text-white opacity-80" />
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* SEO quick summary */}
            <div className="border rounded-lg p-4 bg-gray-50">
              <label className={labelClasses}>وضعیت SEO</label>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-gray-600">عنوان متا</span>
                  <span className={metaTitleValue ? 'text-green-600' : 'text-red-500'}>
                    {metaTitleValue ? '✓' : 'خالی'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-600">توضیحات متا</span>
                  <span className={metaDescValue ? 'text-green-600' : 'text-red-500'}>
                    {metaDescValue ? '✓' : 'خالی'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-600">تصویر شاخص</span>
                  <span className={featuredImagePreview ? 'text-green-600' : 'text-red-500'}>
                    {featuredImagePreview ? '✓' : 'خالی'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-600">مدت مطالعه</span>
                  <span>{estimatedReadingTime} دقیقه</span>
                </div>
              </div>
            </div>
          </div>

          {/* Content / RichTextEditor - last row */}
          <div>
              <div className="flex justify-between items-center mb-2">
                <label className="block text-sm font-medium">محتوای مقاله *</label>
                <div className="flex items-center gap-3 text-xs text-gray-500">
                  <span>{wordCount} کلمه</span>
                  <span>{charCount} کاراکتر</span>
                  <span className="flex items-center gap-1"><Clock className="w-3 h-3" />{estimatedReadingTime} دقیقه</span>
                  {!preview && !showHtmlCode && (
                    <button type="button" onClick={() => setShowHtmlCode(true)}
                      className="px-2 py-1 bg-gray-200 hover:bg-gray-300 rounded text-gray-700">
                      &lt;/&gt; HTML
                    </button>
                  )}
                </div>
              </div>
              {preview ? (
                /* Preview reuses the published rendering boundary so global
                   article CSS + unsaved local CSS behave exactly as they will
                   on the live page. No second renderer. */
                <div className="max-w-none p-4 border rounded-lg min-h-[400px]">
                  <ArticleContent
                    content={content}
                    articleId={article?.id || 'preview'}
                    customCss={customCss}
                  />
                </div>
              ) : showHtmlCode ? (
                <div className="relative">
                  <button type="button" onClick={() => setShowHtmlCode(false)}
                    className="absolute top-2 left-2 z-10 px-3 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded text-sm">
                    بازگشت به ویرایشگر
                  </button>
                  <textarea value={content} onChange={(e) => setContent(e.target.value)}
                    className="w-full px-4 py-2 pt-12 border rounded-lg font-mono text-sm min-h-[400px] bg-gray-50"
                    placeholder="کد HTML محتوای مقاله..." />
                </div>
              ) : (
                <RichTextEditor key={editorKey} content={content} onChange={setContent} />
              )}
            </div>

        </div>
      )}

      {/* ================ TAB: SEO ================ */}
      {activeTab === 'seo' && (
        <div className="grid grid-cols-2 gap-8">
          {/* Left: SEO fields */}
          <div className="space-y-4">
            <div className="flex justify-between items-center">
              <h3 className="font-bold">تنظیمات SEO</h3>
              <button type="button" onClick={autoFillMeta}
                className="text-sm px-3 py-1 bg-purple-100 text-purple-700 rounded hover:bg-purple-200 flex items-center gap-1">
                <Sparkles className="w-3 h-3" />
                تکمیل خودکار
              </button>
            </div>

            <div>
              <div className="flex justify-between items-center mb-1">
                <label className="text-sm font-medium">عنوان متا</label>
                <span className="text-xs text-gray-400">{(metaTitleValue || '').length} / 70</span>
              </div>
              <input type="text" {...register('meta_title')} maxLength={70}
                className={inputClasses} placeholder="عنوان برای موتورهای جستجو..." />
            </div>

            <div>
              <div className="flex justify-between items-center mb-1">
                <label className="text-sm font-medium">توضیحات متا</label>
                <span className="text-xs text-gray-400">{(metaDescValue || '').length} / 160</span>
              </div>
              <textarea {...register('meta_description')} rows={3} maxLength={160}
                className={inputClasses} placeholder="توضیحات برای موتورهای جستجو..." />
            </div>

            <div>
              <label className="text-sm font-medium">کلمات کلیدی</label>
              <div className="flex flex-wrap gap-1.5 p-2 border rounded-lg min-h-[42px] bg-white cursor-text" onClick={() => document.getElementById('keyword-input')?.focus()}>
                {metaKeywords.map((kw, i) => (
                  <span key={i} className="inline-flex items-center gap-1 px-2.5 py-1 bg-purple-100 text-purple-700 rounded-full text-sm">
                    {kw}
                    <button type="button" onClick={() => setMetaKeywords(prev => prev.filter((_, j) => j !== i))} className="hover:text-red-600">
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
                <input
                  id="keyword-input"
                  type="text"
                  value={keywordInput}
                  onChange={(e) => setKeywordInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ',') {
                      e.preventDefault()
                      const val = keywordInput.trim()
                      if (val && !metaKeywords.includes(val)) {
                        setMetaKeywords(prev => [...prev, val])
                      }
                      setKeywordInput('')
                    }
                  }}
                  className="flex-1 min-w-[120px] outline-none border-none text-sm bg-transparent"
                  placeholder="کلیدواژه جدید..."
                />
              </div>
              <p className="text-xs text-gray-500 mt-1">Enter یا کاما برای افزودن هر کلیدواژه</p>
            </div>

            <div>
              <label className="text-sm font-medium">آدرس اصلی مقاله</label>
              <div className="mt-1 px-3 py-2 border rounded-lg bg-gray-50 text-sm text-gray-700 truncate" dir="ltr">
                {articlePreviewUrl}
              </div>
              <p className="text-xs text-gray-500 mt-1">
                این آدرس بهصورت خودکار از نامک مقاله ساخته میشود.
              </p>
            </div>

            <div className="border rounded-lg p-4 bg-gray-50">
              <div className="flex items-center justify-between mb-2">
                <div>
                  <label className="text-sm font-medium">تصویر Open Graph (OG)</label>
                  <p className="text-xs text-gray-500">تصویری که در اشتراک‌گذاری شبکه‌های اجتماعی نمایش داده می‌شود</p>
                </div>
                <button type="button" onClick={() => { loadOgGallery(); setShowOgGallery(true) }}
                  className="text-xs px-2 py-1 bg-blue-100 text-blue-700 rounded hover:bg-blue-200 flex items-center gap-1">
                  <FileImage className="w-3 h-3" />
                  گالری
                </button>
              </div>
              {uploadedImageUploader('og-image-input', ogImagePreview, handleOgImageChange, () => {
                setOgImage(null); setOgImagePreview('')
              })}
              <div className="mt-3">
                <input type="url" value={ogImagePreview} onChange={(e) => setOgImagePreview(e.target.value)}
                  className="w-full px-3 py-2 border rounded-lg text-sm" placeholder="یا URL تصویر را وارد کنید..."
                  disabled={!!ogImage} />
              </div>
            </div>

            {/* OG Gallery Modal */}
            {showOgGallery && (
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50" onClick={() => setShowOgGallery(false)}>
                <div className="bg-white rounded-2xl shadow-2xl w-full max-w-3xl max-h-[80vh] overflow-hidden" onClick={e => e.stopPropagation()}>
                  <div className="flex items-center justify-between p-4 border-b">
                    <h3 className="font-bold text-lg">گالری تصاویر OG</h3>
                    <button type="button" onClick={() => setShowOgGallery(false)} className="p-1 hover:bg-gray-100 rounded-lg">
                      <X className="w-5 h-5" />
                    </button>
                  </div>
                  <div className="p-4 overflow-y-auto max-h-[60vh]">
                    {loadingOgGallery ? (
                      <div className="flex items-center justify-center py-20">
                        <Loader2 className="w-8 h-8 text-blue-600 animate-spin" />
                      </div>
                    ) : galleryOgImages.length === 0 ? (
                      <div className="text-center py-20 text-gray-400">
                        <FileImage className="w-16 h-16 mx-auto mb-4 opacity-50" />
                        <p>تصویری یافت نشد</p>
                      </div>
                    ) : (
                      <div className="grid grid-cols-4 gap-3">
                        {galleryOgImages.map((url, i) => (
                          <button
                            key={i}
                            type="button"
                            onClick={() => { setOgImagePreview(url); setOgImage(null); setShowOgGallery(false) }}
                            className={`relative aspect-video rounded-lg overflow-hidden border-2 hover:border-blue-500 transition-colors ${
                              ogImagePreview === url ? 'border-blue-500' : 'border-gray-200'
                            }`}
                          >
                            <img src={url} alt="" className="w-full h-full object-cover" />
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Right: SEO Preview */}
          <div>
            <h3 className="font-bold mb-4">پیش‌نمایش در گوگل</h3>
            <div className="border rounded-lg p-4 bg-white">
              <div className="max-w-[600px]">
                <div className="text-sm text-green-700 truncate" dir="ltr">{articlePreviewUrl}</div>
                <div className="text-xl text-blue-600 font-medium truncate hover:underline cursor-pointer">
                  {seoPreviewTitle}
                </div>
                {seoPreviewDesc && (
                  <div className="text-sm text-gray-600 mt-1 line-clamp-2">
                    {seoPreviewDesc}
                  </div>
                )}
              </div>
            </div>
            <div className="mt-4 text-xs text-gray-500 space-y-1">
              <p>• عنوان متا باید کمتر از 70 کاراکتر باشد</p>
              <p>• توضیحات متا باید بین 120-160 کاراکتر باشد</p>
              <p>• تصویر شاخص باید حداقل 1200x630 پیکسل باشد</p>
            </div>
          </div>
        </div>
      )}

      {/* ================ TAB: ADVANCED ================ */}
      {activeTab === 'advanced' && (
        <div className="max-w-2xl space-y-6">
          <h3 className="font-bold">تنظیمات پیشرفته</h3>

          <div className="border rounded-lg p-4 space-y-4">
            <div>
              <h4 className="font-bold">مقالات مرتبط</h4>
              <p className="text-xs text-gray-500 mt-1">
                حداکثر ۳ مقاله را برای نمایش در انتهای این مقاله انتخاب کنید.
              </p>
            </div>

            {selectedRelatedArticles.length > 0 && (
              <ol className="space-y-2">
                {selectedRelatedArticles.map((related, index) => (
                  <li
                    key={related.id}
                    className="flex items-center gap-2 rounded-lg border bg-gray-50 p-2"
                  >
                    <span className="w-6 text-center font-bold text-gray-500">{index + 1}</span>
                    <div className="min-w-0 flex-1">
                      <p className="font-medium truncate">{related.title}</p>
                      {related.slug && (
                        <p dir="ltr" className="text-xs text-gray-500 truncate text-right">
                          {related.slug}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => moveRelatedArticle(index, -1)}
                      disabled={index === 0}
                      aria-label="انتقال به بالا"
                      className="rounded p-1 text-gray-600 hover:bg-white disabled:opacity-30"
                    >
                      <ChevronUp className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveRelatedArticle(index, 1)}
                      disabled={index === selectedRelatedArticles.length - 1}
                      aria-label="انتقال به پایین"
                      className="rounded p-1 text-gray-600 hover:bg-white disabled:opacity-30"
                    >
                      <ChevronDown className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRelatedArticleRemove(related.id)}
                      aria-label={`حذف ${related.title}`}
                      className="rounded p-1 text-red-600 hover:bg-red-50"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </li>
                ))}
              </ol>
            )}

            <div className="relative">
              <Search className="absolute right-3 top-3 w-4 h-4 text-gray-400" />
              <input
                type="search"
                value={relatedArticleSearch}
                onChange={(event) => setRelatedArticleSearch(event.target.value)}
                placeholder="جستجوی مقاله منتشرشده..."
                className={`${inputClasses} pr-10`}
                disabled={selectedRelatedArticles.length >= 3}
              />
            </div>

            {selectedRelatedArticles.length >= 3 && (
              <p className="text-xs text-amber-700">
                سقف ۳ مقاله انتخاب شده است. برای انتخاب مقاله دیگر، ابتدا یکی را حذف کنید.
              </p>
            )}

            {selectedRelatedArticles.length < 3 && relatedSearchError && (
              <div className="rounded-lg border border-red-200 bg-red-50 p-3">
                <p className="text-sm text-red-700">خطا در جستجوی مقالات. دوباره تلاش کنید.</p>
                <button
                  type="button"
                  onClick={() => {
                    relatedArticlesCacheRef.current = null
                    setRelatedRetryTick(t => t + 1)
                  }}
                  className="mt-1 text-xs text-red-700 underline"
                >
                  تلاش مجدد
                </button>
              </div>
            )}

            {selectedRelatedArticles.length < 3 && !relatedSearchError && (relatedArticleSearch.trim() || relatedArticleCandidates.length > 0) && (
              <div className="max-h-52 overflow-y-auto rounded-lg border divide-y">
                {loadingRelatedArticles ? (
                  <p className="p-3 text-sm text-gray-500">در حال جستجو...</p>
                ) : relatedArticleCandidates.length > 0 ? (
                  relatedArticleCandidates.map((candidate) => (
                    <button
                      key={candidate.id}
                      type="button"
                      onClick={() => handleRelatedArticleSelect(candidate)}
                      className="w-full px-3 py-2 text-right hover:bg-gray-50"
                    >
                      <span className="block font-medium truncate">{candidate.title}</span>
                      <span className="block text-xs text-gray-500 truncate">
                        {candidate.slug || candidate.category || ''}
                      </span>
                    </button>
                  ))
                ) : (
                  <p className="p-3 text-sm text-gray-500">مقاله‌ای پیدا نشد</p>
                )}
              </div>
            )}
          </div>

          {/* --- Local (per-article) CSS ------------------------------------ */}
          <div className="border rounded-lg p-4 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <label htmlFor="article-custom-css" className={labelClasses}>
                CSS اختصاصی مقاله
              </label>
              {customCss.trim() !== '' && (
                <button
                  type="button"
                  onClick={() => setCustomCss('')}
                  className="px-3 py-1 text-xs bg-gray-100 hover:bg-gray-200 rounded text-gray-700"
                >
                  پاک کردن
                </button>
              )}
            </div>

            <p className="text-xs text-gray-500 leading-6">
              این استایل فقط روی همین مقاله اعمال می‌شود. انتخابگرهای معمولی،{' '}
              <code className="font-mono">@media</code>،{' '}
              <code className="font-mono">@supports</code>،{' '}
              <code className="font-mono">@container</code>،{' '}
              <code className="font-mono">@layer</code>،{' '}
              <code className="font-mono">position: sticky</code>، انیمیشن‌های
              محلی و مقادیر مجاز <code className="font-mono">z-index</code> پشتیبانی
              می‌شوند. <code className="font-mono">position: fixed</code>،{' '}
              <code className="font-mono">@import</code>،{' '}
              <code className="font-mono">url()</code>، انتخابگرهای سراسری و تلاش
              برای خروج از استایل مجاز نیستند.
            </p>

            <textarea
              id="article-custom-css"
              dir="ltr"
              spellCheck={false}
              value={customCss}
              onChange={(e) => setCustomCss(e.target.value)}
              className="w-full px-4 py-3 border rounded-lg font-mono text-sm min-h-[220px] bg-gray-50 text-left"
              placeholder={'.article-callout {\n  border-inline-start-color: #059669;\n}'}
            />

            {groupedCssIssues.length > 0 ? (
              <div
                role="alert"
                className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-700"
              >
                <p className="font-bold mb-1">
                  این CSS شامل {groupedCssIssues.length} نوع دستور پشتیبانی نشده است.
                </p>
                <ul className="list-disc pr-5 space-y-1">
                  {groupedCssIssues.slice(0, 6).map((group, i) => (
                    <li key={i}>
                      <span className="font-mono">{group.message}</span>
                      {' — '}
                      {formatArticleCssIssueLines(group.lines)}
                    </li>
                  ))}
                </ul>
                {groupedCssIssues.length > 6 && (
                  <p className="mt-1 text-xs">
                    و {groupedCssIssues.length - 6} نوع دیگر در اینجا نمایش داده نشد.
                  </p>
                )}
              </div>
            ) : (
              customCss.trim() !== '' && (
                <p className="text-sm text-green-700">✓ این CSS معتبر است و فقط روی همین مقاله اعمال می‌شود.</p>
              )
            )}
          </div>

          <div className="grid grid-cols-2 gap-6">
            <div>
              <label className={labelClasses}>وضعیت انتشار</label>
              <select {...register('status')} className={inputClasses}>
                <option value="draft">پیش‌نویس</option>
                <option value="published">منتشر شده</option>
                <option value="scheduled">زمان‌بندی شده</option>
                <option value="archived">بایگانی شده</option>
              </select>
            </div>

            <div>
              <label className={labelClasses}>زمان انتشار برنامه‌ریزی شده</label>
              <div className="relative">
                <Calendar className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <input type="datetime-local" {...register('scheduled_at')}
                  className={`${inputClasses} pr-10`} />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-6">
            <label className="flex items-center gap-3 p-4 border rounded-lg cursor-pointer hover:bg-gray-50">
              <input type="checkbox" {...register('allow_comments')} className="w-4 h-4 rounded" />
              <div>
                <span className="font-medium">فعال بودن نظرات</span>
                <p className="text-xs text-gray-500">کاربران می‌توانند نظر بدهند</p>
              </div>
            </label>

            <label className="flex items-center gap-3 p-4 border rounded-lg cursor-pointer hover:bg-gray-50">
              <input type="checkbox" {...register('is_featured')} className="w-4 h-4 rounded" />
              <div>
                <span className="font-medium flex items-center gap-1"><Star className="w-4 h-4 text-yellow-500" />مقاله ویژه</span>
                <p className="text-xs text-gray-500">در بالای لیست مقالات نمایش داده می‌شود</p>
              </div>
            </label>
          </div>

          <div>
            <label className={labelClasses}>مدت زمان مطالعه (دقیقه)</label>
            <input type="number" readOnly value={estimatedReadingTime}
              className={`${inputClasses} bg-gray-50`} />
            <p className="text-xs text-gray-500 mt-1">بر اساس تعداد کلمات به صورت خودکار محاسبه می‌شود</p>
          </div>
        </div>
      )}
    </form>
  )
}

function Settings(props: any) {
  return (
    <svg {...props} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
    </svg>
  )
}
