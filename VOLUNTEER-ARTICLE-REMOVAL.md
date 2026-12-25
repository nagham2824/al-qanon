# Volunteer article controls and update dates

- Local drafts: delete after confirmation; active editor and pending autosave cleared, scoped to the logged-in volunteer and device.
- Pending review: withdraw to a retained `withdrawn` status. This is not a permanent database deletion. The author can edit and resubmit; regular admin publication controls do not expose withdrawn articles. Admin publish/save uses the prior status to avoid accidentally publishing a concurrently withdrawn article.
- Published: request removal; the article remains public until the administrator explicitly approves and confirms permanent deletion. Rejecting leaves it published. Requests are private to the administrator and the owning volunteer through the authenticated Edge Function. Requests are idempotent and owner/status-checked. Existing related records follow existing foreign-key deletion rules. Static SEO article pages are regenerated on the next successful Pages publishing job; they may remain accessible until then.
- Article dates: existing `updated_at` remains the source of truth. Preserve `created_at`; show labeled last update with Amsterdam date/time in article metadata and management; static article last-modified date is emitted on the next build (also sitemap and JSON-LD).

## Verification

- `node --test scripts/test-seo-preview.mjs`
- `python tests/build-workspace-preview.py /tmp/aq-removal-preview.html` then `CHROMIUM_PATH=/path/to/chromium node tests/volunteer-removal.cjs` (synthetic browser adapter; all external HTTP blocked).
- `NODE_PATH=/path/to/pglite/node_modules node tests/volunteer-removal-sql.cjs` from repo root (actual SQL run against in-memory PostgreSQL with synthetic data).
- TypeScript syntax checked after type stripping. No live Supabase Edge Function end-to-end test or production migration performed in this checkout.

## Release gates

1. Verify preview database is isolated and contains synthetic records only; take an independently restorable backup before production migration. Apply `supabase/release/volunteer-article-removal.sql` in the preview database once, then deploy `volunteer-auth` to preview. Run real authenticated two-volunteer and admin API integration tests. Confirm old published content is untouched and review with the owner.
2. Obtain approval for production schema/function release. Check latest `main` and migration preconditions; production deploy order is SQL, updated Edge Function, then approved UI/code merge. Existing data must not be deleted to test. The status constraint is broadened; new requests are initially empty. If a rollback is needed, roll frontend/function back first and do not drop new records or restrict statuses until retained requests/withdrawn states are safely handled.
3. Verify official website and Google Pages build. For a real approved article deletion or content edit, regenerate static SEO via the existing publishing job so the current content/date/sitemap reflects the database; no public test article or fake review.
