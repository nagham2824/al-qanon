-- PRODUCTION ACTIVATION: DO NOT RUN BEFORE NOUR'S APPROVAL, verified backup and documented legal holds.
-- Dry-run: aggregate count only. Assess case preservation and maintenance window before activation.
select count(*) as expired_rows from public.reader_reading_history
where last_read_at < statement_timestamp()-interval '30 days';
-- Enable hourly expiration explicitly, as an authorized database owner, only after review.
-- The first run will delete existing expired history, so activation is intentionally commented.
-- select cron.schedule('aq-reader-history-expiry-hourly','7 * * * *','select private.aq_expire_reader_history()');
-- Monitor latest status (do not export reader history):
-- select ran_at,deleted_count from private.aq_reader_retention_runs where not scoped order by ran_at desc limit 24;
-- select status,start_time,end_time from cron.job_run_details where jobid=(select jobid from cron.job where jobname='aq-reader-history-expiry-hourly') order by start_time desc limit 24;
-- Stop future execution (does not restore erased rows):
-- select cron.unschedule('aq-reader-history-expiry-hourly');
