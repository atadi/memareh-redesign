# Todo: Dynamic Article Categories, Pagination and Listing Redesign

- [x] Task 1: DB audit (schema, triggers, RLS, category consumers) + production deployment check
- [x] Task 2: Snapshot of articles + integrity hashes (outside repo) + SHA256 (31B413271292231C886270368A448240B19A13CDD82C492F452E7F1F7B1C7F27)
- [x] Task 3: Migration — article_categories table + RLS + seed 8 categories (applied: 20261203120407)
- [x] Task 4: Migration — FK articles.category → article_categories.id (RESTRICT) + indexes (applied: 20261203120410)
- [ ] Task 5: Update generated DB types
- [ ] Task 6: Shared categories module (cached fetch + invalidation)
- [ ] Task 7: Admin دسته‌بندی مقالات page (CRUD, counts, dialogs)
- [ ] Task 8: Article editor dynamic categories
- [ ] Task 9: Cache invalidation wiring
- [ ] Task 10: /articles pipeline (filter → featured → sort → paginate)
- [ ] Task 11: Featured card + responsive grid
- [ ] Task 12: Pagination controls + URL state validation
- [ ] Task 13: SEO canonicals/noindex
- [ ] Task 14: Reclassification mapping + guarded transaction
- [ ] Task 15: Post-migration verification + legacy cleanup
- [ ] Task 16: Unit tests
- [ ] Task 17: Lint/typecheck/build/push/CI/Vercel + final report
