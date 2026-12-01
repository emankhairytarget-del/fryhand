-- PREPARED ONLY. Apply after 202612010001, once the target project is connected.
begin;
alter table public.freehand_waitlist
  drop constraint freehand_waitlist_interest_check,
  drop constraint freehand_waitlist_source_check,
  add constraint freehand_waitlist_interest_check check (interest in ('unsure','ceramic','clothes','charms','mystery')),
  add constraint freehand_waitlist_source_check check (source in ('hero','footer','kit','mystery')),
  add column id uuid not null default gen_random_uuid() unique,
  add column phone text check (phone is null or phone ~ '^\+[1-9][0-9]{7,14}$'),
  add column whatsapp_opt_in boolean not null default false,
  add constraint freehand_waitlist_whatsapp_phone_check check (not whatsapp_opt_in or phone is not null);
-- One record per person/interest. A later Mystery registration is retained even
-- if that email was already registered for a first-launch kit.
create table public.freehand_waitlist_registrations (
  id uuid primary key default gen_random_uuid(),
  email text not null references public.freehand_waitlist(email),
  interest text not null check (interest in ('unsure','ceramic','clothes','charms','mystery')),
  phone text check (phone is null or phone ~ '^\+[1-9][0-9]{7,14}$'),
  whatsapp_opt_in boolean not null default false,
  language text not null check (language in ('ar','en')),
  source text not null check (source in ('hero','footer','kit','mystery')),
  consent_version text not null default 'launch-v1',
  consented_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (email,interest),
  check (not whatsapp_opt_in or phone is not null)
);
alter table public.freehand_waitlist_registrations enable row level security;
revoke all on public.freehand_waitlist_registrations from anon,authenticated;
grant select,insert on public.freehand_waitlist_registrations to service_role;
insert into public.freehand_waitlist_registrations(email,interest,phone,whatsapp_opt_in,language,source,consent_version,consented_at,created_at)
  select email,interest,phone,whatsapp_opt_in,language,source,consent_version,consented_at,created_at
  from public.freehand_waitlist;
create index freehand_waitlist_registrations_created_idx on public.freehand_waitlist_registrations(created_at desc);
create index freehand_waitlist_registrations_interest_idx on public.freehand_waitlist_registrations(interest,created_at desc);
drop function public.register_freehand_interest(text,text,text,text,text);
create function public.register_freehand_interest(
  p_email text,p_interest text,p_language text,p_source text,p_fingerprint text,
  p_phone text,p_whatsapp_opt_in boolean
) returns boolean language plpgsql security invoker set search_path=public,pg_temp as $$
declare
  attempt_count integer;
  window_time timestamptz:=date_bin(interval '15 minutes',now(),timestamptz '2026-01-01');
begin
  if p_email is null or length(p_email)>254 or p_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
    or p_interest is null or p_interest not in ('unsure','ceramic','clothes','charms','mystery')
    or p_language is null or p_language not in ('ar','en')
    or p_source is null or p_source not in ('hero','footer','kit','mystery')
    or p_fingerprint is null or p_fingerprint !~ '^[a-f0-9]{64}$'
    or (p_phone is not null and p_phone !~ '^\+[1-9][0-9]{7,14}$')
    or p_whatsapp_opt_in is null or (p_whatsapp_opt_in and p_phone is null)
  then raise exception 'Invalid waitlist registration'; end if;
  insert into public.freehand_waitlist_limits as limits values(p_fingerprint,window_time,1)
    on conflict(fingerprint,window_start) do update set attempts=limits.attempts+1
    returning attempts into attempt_count;
  if attempt_count>10 then return false; end if;
  insert into public.freehand_waitlist(email,interest,phone,whatsapp_opt_in,language,source)
    values(lower(trim(p_email)),p_interest,p_phone,p_whatsapp_opt_in,p_language,p_source)
    on conflict(email) do nothing;
  insert into public.freehand_waitlist_registrations(email,interest,phone,whatsapp_opt_in,language,source)
    values(lower(trim(p_email)),p_interest,p_phone,p_whatsapp_opt_in,p_language,p_source)
    on conflict(email,interest) do nothing;
  -- A public form never overwrites previously saved contact/consent information.
  -- Later contact changes should require identity verification in the admin/auth flow.
  delete from public.freehand_waitlist_limits where window_start<now()-interval '1 day';
  return true;
end;
$$;
revoke all on function public.register_freehand_interest(text,text,text,text,text,text,boolean) from public,anon,authenticated;
grant execute on function public.register_freehand_interest(text,text,text,text,text,text,boolean) to service_role;
commit;
