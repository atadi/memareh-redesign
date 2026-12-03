-- =============================================================================
-- Migration: remove legacy article category keys
-- Purpose:   Delete the compatibility seed rows after reclassification.
--
-- Applied ONLY after every article was reclassified into the eight
-- production categories and verification proved zero references:
-- troubleshooting, safety_tips, diy_guide, energy_saving, new_tech and
-- maintenance now have no article (published or otherwise) pointing at them.
-- The articles_category_fk (ON DELETE RESTRICT) would reject this migration
-- if any reference existed.
-- =============================================================================

DO $$
DECLARE
  still_referenced text;
BEGIN
  SELECT string_agg(c.id, ', ')
  INTO still_referenced
  FROM memareh.article_categories c
  JOIN memareh.articles a ON a.category = c.id
  WHERE c.id IN ('troubleshooting', 'safety_tips', 'diy_guide',
                 'energy_saving', 'new_tech', 'maintenance');

  IF still_referenced IS NOT NULL THEN
    RAISE EXCEPTION 'legacy categories still referenced by articles: %', still_referenced;
  END IF;
END
$$;

DELETE FROM memareh.article_categories
WHERE id IN ('troubleshooting', 'safety_tips', 'diy_guide',
             'energy_saving', 'new_tech', 'maintenance');
