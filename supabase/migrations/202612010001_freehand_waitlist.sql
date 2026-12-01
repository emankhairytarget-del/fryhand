-- PREPARED ONLY: not applied to any database.
begin;
create table public.freehand_waitlist (
  email text primary key check (email = lower(trim(email)) and length(email) <= 254),
  interest text not null check (interest in ('unsure','ceramic','clothes','charms')),
  language text not null check (language in ('ar','en')),
  source text not null check (source in ('hero','footer','kit')),
  consent_version text not null default 'launch-v1',
  consented_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
alter table public.freehand_waitlist enable row level security;
revoke all on public.freehand_waitlist from anon, authenticated;
grant select, insert on public.freehand_waitlist to service_role;
create table public.freehand_waitlist_limits (
  fingerprint text not null,
  window_start timestamptz not null,
  attempts integer not null,
  primary key (fingerprint, window_start)
);
alter table public.freehand_waitlist_limits enable row level security;
revoke all on public.freehand_waitlist_limits from anon, authenticated;
grant all on public.freehand_waitlist_limits to service_role;
create function public.register_freehand_interest(
  p_email text, p_interest text, p_language text, p_source text, p_fingerprint text
) returns boolean language plpgsql security invoker set search_path = public, pg_temp as $$
declare
  attempt_count integer;
  window_time timestamptz := date_bin(interval '15 minutes', now(), timestamptz '2026-01-01');
begin
  if p_email is null or length(p_email)>254 or p_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
    or p_interest is null or p_interest not in ('unsure','ceramic','clothes','charms')
    or p_language is null or p_language not in ('ar','en')
    or p_source is null or p_source not in ('hero','footer','kit')
    or p_fingerprint is null or p_fingerprint !~ '^[a-f0-9]{64}$'
  then raise exception 'Invalid waitlist registration'; end if;
  insert into public.freehand_waitlist_limits as limits values (p_fingerprint,window_time,1)
    on conflict (fingerprint,window_start) do update set attempts=limits.attempts+1
    returning attempts into attempt_count;
  if attempt_count>10 then return false; end if;
  insert into public.freehand_waitlist(email,interest,language,source)
    values(lower(trim(p_email)),p_interest,p_language,p_source)
    on conflict (email) do nothing;
  delete from public.freehand_waitlist_limits where window_start<now()-interval '1 day';
  return true;
end;
$$;
revoke all on function public.register_freehand_interest(text,text,text,text,text) from public,anon,authenticated;
grant execute on function public.register_freehand_interest(text,text,text,text,text) to service_role;
commit;
