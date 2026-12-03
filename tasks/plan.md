# Implementation Plan: Dynamic Article Categories, Pagination and Article Listing Redesign

## Overview
Three coordinated changes to Memareh (Next.js 16 + Supabase, Persian RTL):
1. `memareh.article_categories` table + Admin CRUD (RLS-guarded, FK-restricted deletes).
2. Reclassify existing articles into 8 new categories (guarded transaction, only `category` changes).
3. Redesign `/articles`: featured article, 10/20/30 page sizes, server-side pagination with query-param URL state, SEO-preserving.

## Architecture Decisions
- Keep `articles.category` text column; add FK → `article_categories.id` (RESTRICT/RESTRICT).
- `all` stays a virtual filter only; DB CHECK forbids it.
- Migration staged: table+seed → FK → app deploy → reclassify → drop legacy rows.
- Public listing stays on cached lightweight card fields; no content/custom_css in listing.
- Canonicals: `/articles?page=2` self-canonical; filtered/sorted/size-variant pages noindex,follow.

## Task List

### Phase A: Preflight (audit, snapshot)
- [ ] Task 1: DB audit (schema, triggers, RLS, category consumers) + production deployment check
- [ ] Task 2: Snapshot of articles (id, slug, title, category, status, dates, integrity hashes) outside repo + SHA256

### Phase B: Database (tracked migrations)
- [ ] Task 3: Migration `article_categories` table + RLS + seed 8 categories (+ legacy keys if needed)
- [ ] Task 4: Migration FK `articles.category → article_categories.id` RESTRICT + indexes
- [ ] Task 5: Update generated database types

### Phase C: Application — dynamic categories
- [ ] Task 6: Shared categories module (fetch cached, seed fallback, cache tags) replacing hardcoded arrays
- [ ] Task 7: Admin page دسته‌بندی مقالات (list/create/edit/delete, article counts, Persian dialogs)
- [ ] Task 8: Article editor uses DB categories; никогда `همه مقالات`
- [ ] Task 9: Cache invalidation wiring for category mutations

### Phase D: Public listing redesign
- [ ] Task 10: `/articles` server pipeline: filter → featured → sort → paginate (10/20/30)
- [ ] Task 11: Featured card + 3/2/1 responsive grid, Persian labels, result range
- [ ] Task 12: Pagination controls (اولین/قبلی/صفحات/بعدی/آخرین) as real links; URL state validation
- [ ] Task 13: SEO: canonicals, noindex rules, sitemap untouched

### Phase E: Reclassification (after app deploy)
- [ ] Task 14: Classification mapping (id+slug → new category), guarded transaction via Supabase MCP
- [ ] Task 15: Post-migration verification: counts, no lost articles, no invalid refs, snapshot diff, drop legacy categories

### Phase F: Tests + deploy
- [ ] Task 16: Unit tests (category CRUD, pagination, featured selection, SEO, integrity)
- [ ] Task 17: Lint, typecheck, build, commit, push, verify CI/Vercel, final report

## Risks and Mitigations
| Risk | Impact | Mitigation |
|------|--------|------------|
| Triggers touch `updated_at` on reclassification | Wrong updated_at in report | Inspect triggers first; document effect |
| FK breaks deployed app with legacy category values | Listing breaks | Seed legacy keys, stage FK after app compatibility |
| Cache invalidation misses | Stale listing | Reuse existing revalidateTag architecture |

## Open Questions
- None blocking; owner guidance is authoritative.
