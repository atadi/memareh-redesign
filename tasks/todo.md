# Todo: Dynamic Article Categories, Pagination and Listing Redesign

- [x] Task 1: DB audit (schema, triggers, RLS, category consumers) + production deployment check
- [x] Task 2: Snapshot of articles + integrity hashes (outside repo) + SHA256 (31B413271292231C886270368A448240B19A13CDD82C492F452E7F1F7B1C7F27)
- [x] Task 3: Migration — article_categories table + RLS + seed 8 categories (applied: 20261203120407)
- [x] Task 4: Migration — FK articles.category → article_categories.id (RESTRICT) + indexes (applied: 20261203120410)
- [x] Task 5: Update generated DB types
- [x] Task 6: Shared categories module (cached fetch + invalidation)
- [x] Task 7: Admin دسته‌بندی مقالات page (CRUD, counts, dialogs)
- [x] Task 8: Article editor dynamic categories
- [x] Task 9: Cache invalidation wiring (revalidateArticleCategories)
- [x] Task 10: /articles pipeline (filter → featured → sort → paginate)
- [x] Task 11: Featured card + responsive grid
- [x] Task 12: Pagination controls + URL state validation
- [x] Task 13: SEO canonicals/noindex
- [x] Task 14: Reclassification mapping + guarded transaction (67/67 mapped, 0 unresolved)
- [x] Task 15: Post-migration verification + legacy cleanup (applied: 20261203130000)
- [x] Task 16: Unit tests (470 passing)
- [x] Task 17: Lint/typecheck/build/push/CI/Vercel + final report
