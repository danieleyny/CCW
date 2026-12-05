-- Separate self-paid guard enrollment from employer sponsorship. An enrollment
-- does not create a company, invite an employer, or convey case access to one.
create table public.armed_guard_enrollments (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  client_id uuid not null references public.clients(id) on delete cascade,
  case_id uuid not null unique references public.cases(id) on delete cascade,
  payment_id uuid unique references public.payments(id) on delete set null,
  discount_code_fingerprint text,
  discount_price_cents integer check (discount_price_cents between 50 and 99999),
  employer_name text check (length(trim(employer_name)) between 2 and 160),
  residence text check (residence in ('nyc', 'ny_outside', 'outside_ny')),
  employer_support text not null check (employer_support in ('yes', 'no', 'unsure')),
  guard_registration text not null check (guard_registration in ('yes', 'no', 'unsure')),
  pistol_license text not null check (pistol_license in ('yes', 'no', 'unsure')),
  status text not null default 'pending' check (status in ('pending', 'checkout_started', 'paid', 'review')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index armed_guard_enrollments_profile_idx on public.armed_guard_enrollments(profile_id);
create trigger trg_armed_guard_enrollments_updated_at before update on public.armed_guard_enrollments
  for each row execute function public.set_updated_at();

alter table public.armed_guard_enrollments enable row level security;
grant select on public.armed_guard_enrollments to authenticated;
create policy armed_guard_enrollments_read on public.armed_guard_enrollments for select to authenticated
  using (profile_id = auth.uid() or public.is_staff_or_admin());
-- No client write policy: enrollment, payment linkage and status are only
-- changed by authorized server actions and the signature-verified webhook.
