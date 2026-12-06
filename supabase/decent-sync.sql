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

-- Who may press "Sync from Decent": admins and Super Doers, and staff given
-- that one permission (their role stays the same). Only an admin can tick it,
-- because only admins can change cq_staff. To give it to someone, in the SQL
-- Editor: update public.cq_staff set decent_sync = true where email = '<their login email>';
alter table public.cq_staff add column if not exists decent_sync boolean not null default false;

create or replace function public.cq_can_decent_sync() returns boolean
language sql stable security definer set search_path = public as $$
  select public.cq_is_admin() or exists (
    select 1 from public.cq_staff where user_id = auth.uid() and active and decent_sync
  )
$$;
revoke execute on function public.cq_can_decent_sync() from public, anon;
grant execute on function public.cq_can_decent_sync() to authenticated;
