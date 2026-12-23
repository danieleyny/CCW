-- Class requests for a training partner (YAD Tactical Academy). The client
-- books with the partner and pays the partner directly: no payment is stored.
-- There is no public policy. Visitors submit only through the server route.
create table public.training_partner_leads (
  id uuid primary key default gen_random_uuid(),
  partner text not null check (partner in ('yad')),
  place text not null check (place in ('nyc','nj','both')),
  lives text not null check (lives in ('in','out','nyc','nj')),
  need text not null check (need in ('first','renew','unsure')),
  class_key text not null check (class_key in (
    'nyc_first_resident','nyc_first_nonresident','nyc_renewal',
    'nj_first_resident','nj_first_nonresident','nj_renewal',
    'dual_state','dual_renewal','not_sure')),
  group_size text check (group_size in ('1','2','3-4','5+')),
  -- The partner's price for one person when the request was made. Null when the
  -- partner quotes it, or when no class was chosen.
  price_cents integer check (price_cents > 0),
  location text not null check (location in ('fidi','midwood','longbranch','yours')),
  address_line1 text, address_line2 text, city text, state text, zip text,
  name text not null, email text not null, mobile text not null,
  consent_text text not null, consented_at timestamptz not null,
  utm jsonb not null default '{}'::jsonb,
  is_test boolean not null default true,
  status text not null default 'new' check (status in ('new','introduced','booked','closed')),
  staff_notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Only a carry class has a group.
  constraint partner_lead_group check ((need = 'first') = (group_size is not null)),
  -- Hold a street address only when the partner is travelling to it.
  constraint partner_lead_address check (
    case when location = 'yours'
      then address_line1 is not null and city is not null and state is not null and zip is not null
      else num_nonnulls(address_line1, address_line2, city, state, zip) = 0
    end)
);
create index training_partner_leads_status_idx on public.training_partner_leads(status, created_at desc);
create index training_partner_leads_repeat_idx on public.training_partner_leads(partner, email, class_key, created_at desc);

alter table public.training_partner_leads enable row level security;
revoke all on public.training_partner_leads from anon;
create policy training_partner_leads_staff on public.training_partner_leads
  for all to authenticated
  using ((select public.is_staff_or_admin()))
  with check ((select public.is_staff_or_admin()));
