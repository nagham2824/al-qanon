# Reader review release rollback

Pre-release main: 6c61af4b1b37ec1a787de328c21cf4607ac9ddd8 (retained on backup/aq-before-reader-review-20261224).
Read-only production preflight: article_reviews and reader_profiles and both review trigger functions absent; existing published IDs 18 and 20. No existing records or tables are edited by reader-review-only.sql.

If immediate rollback is required, revert the release commit and revoke API access to the two new tables in a transaction. Preserve any genuine reader records created after launch. Only if both new tables are empty, and after explicit approval, drop the two review triggers, new tables and two new functions to restore the prior schema. No other tables, data or credentials should be altered. A full production database backup is not represented by this targeted pre-change checkpoint.

The preview transaction tested authenticated submission, pending-row privacy, unpublished article rejection, admin moderation, approved visibility and protection of user IDs, then rolled back all synthetic data. No production test records are permitted.
