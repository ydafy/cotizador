-- Smoke test: pgTAP loads and `supabase test db` runs the files in this folder.
begin;
select plan(1);

select isnt_empty(
  $$ select 1 from pg_extension where extname = 'pgtap' $$,
  'the pgtap extension is installed'
);

select * from finish();
rollback;
