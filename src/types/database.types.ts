// Database types based on memareh schema
export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type ArticleStatus = 'draft' | 'published' | 'archived' | 'scheduled'

export interface ArticleTag {
  id: string
  name: string
  slug: string
  created_at: string | null
}

export interface ArticleRelatedArticle {
  article_id: string
  related_article_id: string
  position: number
  created_at: string
}

export interface ArticleCategoryRow {
  id: string
  title: string
  display_order: number
  created_at: string
  updated_at: string
}

export interface ArticleRow {
  id: string
  title: string
  slug: string | null
  excerpt: string | null
  content: string | null
  featured_image: string | null
  featured_image_alt: string | null
  category: string | null
  author_id: string | null
  author_name: string | null
  allow_comments: boolean | null
  status: ArticleStatus
  meta_title: string | null
  meta_description: string | null
  meta_keywords: string[] | null
  og_image: string | null
  /** Optional per-article CSS. Validated + scoped before render. */
  custom_css: string | null
  reading_time: number | null
  view_count: number | null
  is_featured: boolean | null
  video_url: string | null
  scheduled_at: string | null
  published_at: string | null
  created_at: string | null
  updated_at: string | null
  tags?: ArticleTag[]
}

export interface Database {
  memareh: {
    Tables: {
      articles: {
        Row: ArticleRow
        Insert: {
          id?: string
          title: string
          slug?: string | null
          excerpt?: string | null
          content?: string | null
          featured_image?: string | null
          featured_image_alt?: string | null
          category?: string | null
          author_id?: string | null
          author_name?: string | null
          allow_comments?: boolean | null
          status?: ArticleStatus
          meta_title?: string | null
          meta_description?: string | null
          meta_keywords?: string[] | null
          og_image?: string | null
          custom_css?: string | null
          reading_time?: number | null
          view_count?: number | null
          is_featured?: boolean | null
          video_url?: string | null
          scheduled_at?: string | null
          published_at?: string | null
          created_at?: string | null
          updated_at?: string | null
        }
        Update: {
          id?: string
          title?: string
          slug?: string | null
          excerpt?: string | null
          content?: string | null
          featured_image?: string | null
          featured_image_alt?: string | null
          category?: string | null
          author_id?: string | null
          author_name?: string | null
          allow_comments?: boolean | null
          status?: ArticleStatus
          meta_title?: string | null
          meta_description?: string | null
          meta_keywords?: string[] | null
          og_image?: string | null
          custom_css?: string | null
          reading_time?: number | null
          view_count?: number | null
          is_featured?: boolean | null
          video_url?: string | null
          scheduled_at?: string | null
          published_at?: string | null
          created_at?: string | null
          updated_at?: string | null
        }
      }
      article_tags: {
        Row: ArticleTag
        Insert: {
          id?: string
          name: string
          slug: string
          created_at?: string | null
        }
        Update: {
          id?: string
          name?: string
          slug?: string
          created_at?: string | null
        }
      }
      article_tag_relations: {
        Row: {
          article_id: string
          tag_id: string
          created_at: string | null
        }
        Insert: {
          article_id: string
          tag_id: string
          created_at?: string | null
        }
        Update: {
          article_id?: string
          tag_id?: string
          created_at?: string | null
        }
      }
      article_related_articles: {
        Row: ArticleRelatedArticle
        Insert: {
          article_id: string
          related_article_id: string
          position: number
          created_at?: string
        }
        Update: {
          article_id?: string
          related_article_id?: string
          position?: number
          created_at?: string
        }
      }
      article_categories: {
        Row: ArticleCategoryRow
        Insert: {
          id: string
          title: string
          display_order?: number
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          title?: string
          display_order?: number
          created_at?: string
          updated_at?: string
        }
      }
      services: {
        Row: {
          id: string
          name_fa: string
          slug: string
          description: string | null
          category: 'installation' | 'repair' | 'maintenance' | 'emergency' | 'inspection'
          base_price: number | null
          price_unit: string | null
          estimated_duration: number | null
          requires_site_visit: boolean | null
          is_emergency: boolean | null
          icon: string | null
          image_url: string | null
          popular: boolean | null
          active: boolean | null
          metadata: Json | null
          created_at: string | null
        }
        Insert: {
          id?: string
          name_fa: string
          slug: string
          description?: string | null
          category: 'installation' | 'repair' | 'maintenance' | 'emergency' | 'inspection'
          base_price?: number | null
          price_unit?: string | null
          estimated_duration?: number | null
          requires_site_visit?: boolean | null
          is_emergency?: boolean | null
          icon?: string | null
          image_url?: string | null
          popular?: boolean | null
          active?: boolean | null
          metadata?: Json | null
          created_at?: string | null
        }
        Update: {
          id?: string
          name_fa?: string
          slug?: string
          description?: string | null
          category?: 'installation' | 'repair' | 'maintenance' | 'emergency' | 'inspection'
          base_price?: number | null
          price_unit?: string | null
          estimated_duration?: number | null
          requires_site_visit?: boolean | null
          is_emergency?: boolean | null
          icon?: string | null
          image_url?: string | null
          popular?: boolean | null
          active?: boolean | null
          metadata?: Json | null
          created_at?: string | null
        }
      }
      profiles: {
        Row: {
          id: string
          full_name: string
          phone: string
          alternate_phone: string | null
          email: string | null
          address: string | null
          city: string | null
          postal_code: string | null
          role: 'customer' | 'technician' | 'admin' | null
          status: 'active' | 'inactive' | 'suspended' | null
          avatar_url: string | null
          national_id: string | null
          created_at: string | null
          updated_at: string | null
        }
      }
      article_comments: {
        Row: {
          id: string
          article_id: string
          user_id: string | null
          parent_id: string | null
          content: string
          status: 'pending' | 'approved' | 'rejected'
          rejection_reason: string | null
          approved_by: string | null
          approved_at: string | null
          guest_name: string | null
          guest_email: string | null
          guest_token: string | null
          created_at: string | null
          updated_at: string | null
        }
        Insert: {
          id?: string
          article_id: string
          user_id?: string | null
          parent_id?: string | null
          content: string
          status?: 'pending' | 'approved' | 'rejected'
          rejection_reason?: string | null
          approved_by?: string | null
          approved_at?: string | null
          guest_name?: string | null
          guest_email?: string | null
          guest_token?: string | null
          created_at?: string | null
          updated_at?: string | null
        }
        Update: {
          id?: string
          article_id?: string
          user_id?: string | null
          parent_id?: string | null
          content?: string
          status?: 'pending' | 'approved' | 'rejected'
          rejection_reason?: string | null
          approved_by?: string | null
          approved_at?: string | null
          guest_name?: string | null
          guest_email?: string | null
          guest_token?: string | null
          created_at?: string | null
          updated_at?: string | null
        }
      }
      comment_likes: {
        Row: {
          comment_id: string
          user_id: string
          created_at: string | null
        }
        Insert: {
          comment_id: string
          user_id: string
          created_at?: string | null
        }
        Update: {
          comment_id?: string
          user_id?: string
          created_at?: string | null
        }
      }
      article_ratings: {
        Row: {
          id: string
          article_id: string
          user_id: string
          rating: number
          created_at: string | null
        }
        Insert: {
          id?: string
          article_id: string
          user_id: string
          rating: number
          created_at?: string | null
        }
        Update: {
          id?: string
          article_id?: string
          user_id?: string
          rating?: number
          created_at?: string | null
        }
      }
    }
    Views: {
      article_tags_view: {
        Row: {
          article_id: string
          tags: Json
        }
      }
    }
    Functions: {
      increment_article_view: {
        Args: { article_uuid: string }
        Returns: void
      }
      search_articles: {
        Args: { search_query: string }
        Returns: ArticleRow[]
      }
      migrate_tags_to_relations: {
        Args: Record<string, never>
        Returns: string
      }
      auto_publish_scheduled: {
        Args: Record<string, never>
        Returns: number
      }
      calculate_article_rating: {
        Args: { article_uuid: string }
        Returns: {
          average_rating: number
          total_ratings: number
          rating_distribution: Json
        }
      }
    }
    Enums: {}
  }
}
