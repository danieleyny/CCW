-- An invitation is not authority to attach an arbitrary account to a company.
-- Only the pre-provisioned, named representative may accept it; consent remains
-- a separate prerequisite for seeing the case. Return the CASE id, not the
-- sponsorship id, because the caller redirects to /sponsor/<case id>.
create or replace function public.sponsor_accept_invite(p_token text)
returns uuid
language plpgsql volatile security definer set search_path = public as $$
declare
  v_sponsorship uuid;
  v_case uuid;
begin
  if auth.uid() is null then raise exception 'Not authorized'; end if;
  select s.id, s.case_id into v_sponsorship, v_case
    from public.case_sponsorships s
    join public.profiles p on p.id = auth.uid()
      and p.role = 'sponsor' and p.sponsor_id = s.sponsor_id
   where s.invite_token = p_token and s.revoked_at is null
     and lower(s.invited_email) = lower(coalesce(auth.jwt()->>'email', ''))
     and (s.rep_profile_id is null or s.rep_profile_id = auth.uid())
   for update of s;
  if v_sponsorship is null then raise exception 'Invalid or unavailable invitation'; end if;
  update public.case_sponsorships set rep_profile_id = auth.uid() where id = v_sponsorship;
  return v_case;
end $$;
revoke all on function public.sponsor_accept_invite(text) from public, anon;
grant execute on function public.sponsor_accept_invite(text) to authenticated;

-- Consent names a representative, not every account at the same company. Apply
-- that same per-representative boundary to every sponsor read surface.
create or replace function public.sponsor_active_scope(p_case_id uuid)
returns public.sponsorship_scope language sql stable security definer set search_path = public as $$
  select s.scope from public.case_sponsorships s
  join public.profiles p on p.id = auth.uid() and p.role = 'sponsor' and p.sponsor_id = s.sponsor_id
  where s.case_id = p_case_id and s.rep_profile_id = auth.uid()
    and s.status = 'active' and s.applicant_consented_at is not null and s.revoked_at is null
  limit 1
$$;

create or replace view public.sponsor_case_scope with (security_barrier = true) as
  select c.id as case_id, s.id as sponsorship_id, s.sponsor_id, s.scope, c.stage, c.license_track,
    cl.full_name as applicant_name, c.county_license_expires_on, c.updated_at
  from public.case_sponsorships s
  join public.profiles p on p.id = auth.uid() and p.role = 'sponsor' and p.sponsor_id = s.sponsor_id
  join public.cases c on c.id = s.case_id
  join public.clients cl on cl.id = c.client_id
  where s.rep_profile_id = auth.uid() and s.status = 'active'
    and s.applicant_consented_at is not null and s.revoked_at is null;

create or replace view public.sponsor_requirement_feed with (security_barrier = true) as
  select cr.id as case_requirement_id, cr.case_id, s.id as sponsorship_id, cr.req_code, cr.status,
    cr.document_id, r.party, r.title, r.description, r.authority, r.severity, r.blocking, r.document_type,
    public.party_scope(cr.requirement_id, 'sponsor', s.scope) as scope
  from public.case_requirements cr
  join public.requirements r on r.id = cr.requirement_id
  join public.case_sponsorships s on s.case_id = cr.case_id
  join public.profiles p on p.id = auth.uid() and p.role = 'sponsor' and p.sponsor_id = s.sponsor_id
  where s.rep_profile_id = auth.uid() and s.status = 'active'
    and s.applicant_consented_at is not null and s.revoked_at is null
    and public.party_scope(cr.requirement_id, 'sponsor', s.scope) <> 'hidden';

create or replace view public.sponsor_roster_progress with (security_barrier = true) as
  select cr.case_id, s.id as sponsorship_id, cr.req_code,
    case cr.req_code when 'REF-01' then 4 when 'REF-02' then 2 else null end as required_count,
    (select count(*) from public.character_references x where x.case_id = cr.case_id and x.notarized) as done_count,
    (select count(*) from public.character_references x where x.case_id = cr.case_id) as invited_count
  from public.case_requirements cr
  join public.case_sponsorships s on s.case_id = cr.case_id
  join public.profiles p on p.id = auth.uid() and p.role = 'sponsor' and p.sponsor_id = s.sponsor_id
  where s.rep_profile_id = auth.uid() and s.status = 'active'
    and s.applicant_consented_at is not null and s.revoked_at is null
    and cr.req_code in ('REF-01', 'REF-02')
    and public.party_scope(cr.requirement_id, 'sponsor', s.scope) <> 'hidden';

create or replace view public.sponsor_document_feed with (security_barrier = true) as
  select d.id as document_id, d.case_id, s.id as sponsorship_id, cr.id as case_requirement_id,
    cr.req_code, r.party, d.type, d.file_name, d.status, d.generated, d.signed_at, d.notarized,
    d.version, d.created_at, d.review_notes
  from public.documents d
  join public.case_requirements cr on cr.case_id = d.case_id and cr.document_id = d.id
  join public.requirements r on r.id = cr.requirement_id
  join public.case_sponsorships s on s.case_id = d.case_id
  join public.profiles p on p.id = auth.uid() and p.role = 'sponsor' and p.sponsor_id = s.sponsor_id
  where s.rep_profile_id = auth.uid() and s.status = 'active'
    and s.applicant_consented_at is not null and s.revoked_at is null
    and public.party_scope(cr.requirement_id, 'sponsor', s.scope) = 'full';
