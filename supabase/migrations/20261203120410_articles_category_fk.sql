-- =============================================================================
-- Migration: 20261203010000_articles_category_fk
-- Purpose:   Anchor memareh.articles.category to memareh.article_categories.
--
-- Restrictive behavior in BOTH directions:
--   - ON DELETE RESTRICT: a category cannot be deleted while ANY article
--     references it (draft, scheduled and archived included — the FK counts
--     every row, not just published ones).
--   - ON UPDATE RESTRICT: category identifiers never change behind the app's
--     back; renaming happens only on the display title.
--
-- Safe to apply because 20261203000000 seeded every legacy category value
-- currently present in memareh.articles.category.
-- =============================================================================

DO $$
DECLARE
  orphan_values text;
BEGIN
  -- Guard: every existing category value must exist in article_categories.
  SELECT string_agg(DISTINCT a.category, ', ')
  INTO orphan_values
  FROM memareh.articles a
  LEFT JOIN memareh.article_categories c ON c.id = a.category
  WHERE a.category IS NOT NULL AND c.id IS NULL;

  IF orphan_values IS NOT NULL THEN
    RAISE EXCEPTION 'articles.category values missing from article_categories: %', orphan_values;
  END IF;
END
$$;

ALTER TABLE memareh.articles
  ADD CONSTRAINT articles_category_fk
  FOREIGN KEY (category)
  REFERENCES memareh.article_categories (id)
  ON DELETE RESTRICT
  ON UPDATE RESTRICT;

-- memareh.articles.category already has idx_articles_category; no new index.
