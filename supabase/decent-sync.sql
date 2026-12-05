-- "Sync from Decent": the one request between the app and the office PC.
-- Run once in Supabase: SQL Editor -> New query -> paste -> Run. Safe to run again.
-- Only the Edge Function decent-sync (service key) can read or change this table;
-- no login and no public key can. It never touches parties, bills or payments.
create table if not exists public.cq_decent_job (
  id           int primary key default 1 check (id = 1),
  job_id       text,
  status       text not null default 'idle',
  requested_by text,
  requested_at timestamptz,
  finished_at  timestamptz,
  result       jsonb,
  error        text,
  pc_seen_at   timestamptz
);
insert into public.cq_decent_job (id) values (1) on conflict (id) do nothing;

alter table public.cq_decent_job enable row level security;
revoke all on public.cq_decent_job from public, anon, authenticated;
grant select, insert, update on public.cq_decent_job to service_role;
