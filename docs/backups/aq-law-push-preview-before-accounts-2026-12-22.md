# AQ Law isolated preview restore point

Restore point created before the account and translation preview work on 2026-12-22.

## Repository restore point

- Repository: `nagham2824/al-qanon`
- Protected restore branch: `backup/pre-work-review-2026-12-22`
- Restore commit: `efab98f2bb180788feb8f7d9a9e09fb9a04afeb6`
- The preview work is on `work/aq-review-preview-2026-12-22`; it is not the restore branch.
- To restore the site source, check out or redeploy the restore branch/commit. The latest official production deployment is still based on this restore commit.

## Supabase preview baseline

- Project: `aq-law-push-preview` (`lpzcheracvlenxdfjozj`), EU West, `ACTIVE_HEALTHY`.
- Baseline migration: `20261218151609_create_web_push_preview_tables`.
- At baseline, `web_push_subscriptions`, `web_push_dispatches`, and `web_push_rate_windows` each had 0 rows and RLS enabled.
- Production project `vmrhohvvdapvebxxiilu` was not changed. Its schema was inspected read-only after this restore point to check deployment compatibility.

## Preview-only migrations applied after baseline

1. `20261222132835_preview_test_accounts_base`
2. `20261222132848_preview_test_article_translations`
3. `20261222132911_preview_test_reader_accounts_reviews`
4. `20261222133909_preview_runtime_compatibility_fix`
5. `20261222134001_preview_auth_string_defaults`
6. `20261222134502_preview_volunteer_identity_alignment`

A test-only identity sequence was aligned after an initial insert collision. This did not change production.

## Scope and recovery

All account, article, translation, and moderation test records are synthetic or preview-only. The latest source changes are isolated on the work branch. Use the repository restore branch above to restore the prior source snapshot. Do not merge this preview branch into production until production schema/backups and required migrations have been reviewed.

No production data export or database restore was performed. The preview-only Supabase project can be rebuilt from the baseline migration and the listed migrations; the production project must not be used as a restore target.
