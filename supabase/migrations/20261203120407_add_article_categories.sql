-- =============================================================================
-- Migration: 20261203000000_add_article_categories
-- Purpose:   Database-driven article categories for memareh.articles.
--
-- Strictly additive: creates memareh.article_categories, its RLS model,
-- an updated_at trigger mirroring the articles trigger, and seeds the
-- eight production categories plus legacy keys still referenced by
-- existing article rows (kept ONLY for FK compatibility; they are removed
-- by 20261203020000_remove_legacy_article_categories.sql once
-- reclassification has migrated every article off them).
--
-- The virtual "all" filter exists only in the application layer and is
-- forbidden as a database row (article_categories_id_not_virtual_all).
-- =============================================================================

CREATE TABLE memareh.article_categories (
  id text PRIMARY KEY,
  title text NOT NULL,
  display_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),

  -- The virtual "all" filter must never exist as a database category.
  CONSTRAINT article_categories_id_not_virtual_all CHECK (id <> 'all'),
  -- Stable, machine-friendly identifiers: lowercase slug-style text
  -- (underscores allowed for the seeded legacy keys).
  CONSTRAINT article_categories_id_format
    CHECK (id ~ '^[a-z0-9]+([_-][a-z0-9]+)*$' AND char_length(id) <= 64),
  -- Editable display title: non-empty, bounded.
  CONSTRAINT article_categories_title_format
    CHECK (char_length(btrim(title)) BETWEEN 1 AND 120),
  CONSTRAINT article_categories_display_order_positive
    CHECK (display_order >= 0),
  -- Duplicate display titles are rejected (admin create enforces this too).
  CONSTRAINT article_categories_title_unique UNIQUE (title)
);

CREATE INDEX article_categories_display_order_idx
  ON memareh.article_categories (display_order, id);

-- Mirror the articles updated_at pattern: set updated_at on every UPDATE.
CREATE OR REPLACE FUNCTION memareh.update_article_categories_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_update_article_categories_updated_at
BEFORE UPDATE ON memareh.article_categories
FOR EACH ROW
EXECUTE FUNCTION memareh.update_article_categories_updated_at();

ALTER TABLE memareh.article_categories ENABLE ROW LEVEL SECURITY;

-- Public anonymous visitors read identifiers and display titles.
CREATE POLICY "Public read article categories"
ON memareh.article_categories
FOR SELECT
TO public
USING (true);

-- Only administrators create, rename, reorder or delete categories.
CREATE POLICY "Admin manage article categories"
ON memareh.article_categories
FOR ALL
TO public
USING (memareh.is_admin())
WITH CHECK (memareh.is_admin());

GRANT SELECT
ON TABLE memareh.article_categories
TO anon;

GRANT SELECT, INSERT, UPDATE, DELETE
ON TABLE memareh.article_categories
TO authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE
ON TABLE memareh.article_categories
TO service_role;

-- =============================================================================
-- Seed: the eight production categories (owner-specified display order).
-- =============================================================================
INSERT INTO memareh.article_categories (id, title, display_order) VALUES
  ('tehran-north',                'برقکار شمال تهران', 1),
  ('tehran-west',                 'برقکار غرب تهران', 2),
  ('tehran-central',              'برقکار مرکز تهران', 3),
  ('tehran-east',                 'برقکار شرق تهران', 4),
  ('tehran-south',                'برقکار جنوب تهران', 5),
  ('emergency-electrician',       'برقکار فوری و انتخاب برقکار', 6),
  ('troubleshooting-safety',      'عیب‌یابی و ایمنی برق', 7),
  ('installation-repair-saving',  'نصب، تعمیر و صرفه‌جویی', 8)
ON CONFLICT (id) DO NOTHING;

-- =============================================================================
-- Seed: legacy keys still referenced by existing memareh.articles rows.
-- These exist ONLY so the foreign key in 20261203010000 can attach safely
-- while the deployed application still uses hardcoded legacy values.
-- They are removed by 20261203020000 after reclassification verifies that
-- no article references them anymore.
-- =============================================================================
INSERT INTO memareh.article_categories (id, title, display_order) VALUES
  ('troubleshooting', 'عیب‌یابی',           20),
  ('safety_tips',     'نکات ایمنی',         21),
  ('diy_guide',       'آموزش تعمیرات',      22),
  ('energy_saving',   'صرفه‌جویی انرژی',    23),
  ('new_tech',        'تکنولوژی جدید',      24),
  ('maintenance',     'نگهداری',            25)
ON CONFLICT (id) DO NOTHING;
