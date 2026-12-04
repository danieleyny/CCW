-- Service-role-only entry point. Lock the case before checking that it is an
-- unused lead: never repurpose an existing customer's application or payment.
create or replace function public.create_guard_enrollment(
  p_profile_id uuid, p_case_id uuid, p_employer_name text, p_residence text,
  p_employer_support text, p_guard_registration text, p_pistol_license text
) returns uuid language plpgsql security invoker set search_path = public as $$
declare
  v_case public.cases%rowtype;
  v_client public.clients%rowtype;
  v_id uuid;
  v_payment uuid;
begin
  select * into v_case from public.cases where id = p_case_id for update;
  if not found then raise exception 'case not found'; end if;
  select * into v_client from public.clients where id = v_case.client_id for update;
  if not found or v_client.profile_id is distinct from p_profile_id then
    raise exception 'case ownership mismatch';
  end if;
  select id into v_id from public.armed_guard_enrollments
    where case_id = p_case_id and profile_id = p_profile_id;
  if v_id is not null then return v_id; end if;
  if v_case.brand is distinct from 'gln' or v_case.stage is distinct from 'lead' or v_case.application_type is not null
     or v_case.service_mode is not null
     or exists (select 1 from public.payments where case_id = p_case_id)
     or exists (select 1 from public.documents where case_id = p_case_id)
     or exists (select 1 from public.intake_sessions where case_id = p_case_id)
     or exists (select 1 from public.case_requirements where case_id = p_case_id)
     or exists (select 1 from public.requirement_answers where case_id = p_case_id)
     or exists (select 1 from public.case_facts where case_id = p_case_id)
     or exists (select 1 from public.character_references where case_id = p_case_id)
     or exists (select 1 from public.cohabitants where case_id = p_case_id)
     or exists (select 1 from public.disclosures where case_id = p_case_id)
     or exists (select 1 from public.case_notes where case_id = p_case_id)
     or exists (select 1 from public.case_sponsorships where case_id = p_case_id) then
    raise exception 'existing case requires staff review';
  end if;
  insert into public.payments(case_id, client_id, amount_cents, currency, type, status, description, package_key, brand)
    values (p_case_id, v_client.id, 100000, 'usd', 'full', 'pending', 'Armed guard application preparation — full service fee', 'armed_guard', 'gln')
    returning id into v_payment;
  insert into public.armed_guard_enrollments(profile_id, client_id, case_id, payment_id, employer_name,
    residence, employer_support, guard_registration, pistol_license)
    values (p_profile_id, v_client.id, p_case_id, v_payment, trim(p_employer_name), p_residence,
      p_employer_support, p_guard_registration, p_pistol_license)
    returning id into v_id;
  update public.cases set license_track = 'sponsored_unresolved' where id = p_case_id;
  insert into public.activity_log(actor, case_id, client_id, action, entity, entity_id, detail)
    values (p_profile_id, p_case_id, v_client.id, 'armed_guard.enrollment_created', 'armed_guard_enrollment', v_id,
      jsonb_build_object('payment_id', v_payment));
  return v_id;
end $$;
revoke all on function public.create_guard_enrollment(uuid, uuid, text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.create_guard_enrollment(uuid, uuid, text, text, text, text, text) to service_role;
