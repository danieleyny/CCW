alter table public.cases
  add column training_scheduled_on date,
  add column training_school text,
  add column training_certificate_id uuid references public.documents(id) on delete set null,
  add column training_recorded_by uuid;

-- Only server actions can assert staff provenance. Serialize intake and corrections.
create function public.save_case_training(
  p_case uuid, p_actor uuid, p_mode text, p_date date, p_expiry date,
  p_school text, p_certificate uuid, p_note text
) returns void language plpgsql security invoker set search_path = '' as $$
declare existing public.cases%rowtype;
begin
  select * into strict existing from public.cases where id=p_case for update;
  if p_mode='intake' then
    if existing.training_recorded_by is not null then return; end if;
  else
    if not exists(select 1 from public.profiles where id=p_actor and role in ('admin','staff'))
      or p_date is null then raise exception 'Invalid training record'; end if;
    if p_mode='schedule' then
      update public.cases set training_scheduled_on=p_date where id=p_case;
      return;
    end if;
    if p_mode is distinct from 'complete' or nullif(trim(p_school),'') is null
      or p_date > (now() at time zone 'America/New_York')::date or p_expiry is null
      or not exists(select 1 from public.documents where id=p_certificate and case_id=p_case
        and type='training_cert' and file_path is not null and not stale and status::text <> 'rejected')
      then raise exception 'Check certificate and date'; end if;
  end if;
  update public.cases set training_completed_on=p_date, training_expires_on=p_expiry,
    training_recorded_by=p_actor, training_school=p_school, training_certificate_id=p_certificate,
    training_scheduled_on=case when p_mode='complete' then null else training_scheduled_on end
    where id=p_case;
  if p_note is not null then
    update public.case_requirements set notes=p_note where case_id=p_case and req_code in ('TRN-01','RNW-01');
  end if;
end $$;
revoke all on function public.save_case_training(uuid,uuid,text,date,date,text,uuid,text) from public, anon, authenticated;
grant execute on function public.save_case_training(uuid,uuid,text,date,date,text,uuid,text) to service_role;
