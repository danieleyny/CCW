-- Fully waived guard enrollments are not Stripe payments. Redemption, the
-- one-use claim and access-granting records must succeed in one transaction.
alter table public.armed_guard_enrollments
  drop constraint armed_guard_enrollments_discount_price_cents_check;
alter table public.armed_guard_enrollments
  add constraint armed_guard_enrollments_discount_price_cents_check
  check (discount_price_cents = 0 or discount_price_cents between 50 and 99999);

create function public.redeem_guard_full_discount(
  p_payment_id uuid, p_profile_id uuid, p_fingerprint text, p_label text
) returns uuid language plpgsql security invoker set search_path = public as $$
declare
  v_payment public.payments%rowtype;
  v_enrollment public.armed_guard_enrollments%rowtype;
  v_case public.cases%rowtype;
  v_claim text;
begin
  if p_fingerprint is null or p_fingerprint !~ '^[0-9a-f]{64}$'
    or p_label is null or length(trim(p_label)) = 0 then
    raise exception 'invalid discount';
  end if;
  select * into v_payment from public.payments where id = p_payment_id for update;
  if not found then raise exception 'payment not found'; end if;
  select * into v_enrollment from public.armed_guard_enrollments where payment_id = p_payment_id for update;
  if not found then raise exception 'enrollment not found'; end if;
  select * into v_case from public.cases where id = v_enrollment.case_id for update;
  if not found or v_enrollment.profile_id is distinct from p_profile_id
    or v_payment.case_id is distinct from v_enrollment.case_id
    or v_payment.client_id is distinct from v_enrollment.client_id
    or v_case.client_id is distinct from v_enrollment.client_id
    or v_payment.brand <> 'gln' or v_case.brand <> 'gln'
    or v_payment.package_key <> 'armed_guard' or v_payment.currency <> 'usd' then
    raise exception 'invalid guard enrollment';
  end if;
  -- A retry is valid only for this same case and its already-claimed waiver.
  if v_payment.status = 'paid' and v_enrollment.status = 'paid'
    and v_payment.amount_cents = 0 and v_enrollment.discount_price_cents = 0
    and v_enrollment.discount_code_fingerprint = p_fingerprint
    and exists (select 1 from public.promo_code_claims where code_fingerprint = p_fingerprint
      and case_id = v_case.id and client_id = v_enrollment.client_id) then
    return v_enrollment.id;
  end if;
  -- Never switch an existing Stripe session or overwrite an earlier reservation.
  if v_payment.status <> 'pending' or v_enrollment.status <> 'pending'
    or v_payment.amount_cents <> 100000 or v_payment.stripe_session_id is not null
    or v_case.license_track is distinct from 'sponsored_unresolved'
    or (v_case.service_mode is not null and v_case.service_mode <> 'concierge') then
    raise exception 'guard enrollment requires review';
  end if;
  v_claim := public.claim_promo_code(p_fingerprint, p_label, v_case.id, v_enrollment.client_id, 1);
  if v_claim <> 'claimed' then raise exception 'discount unavailable'; end if;
  update public.payments set amount_cents = 0, status = 'paid', paid_at = now(),
    description = 'Armed guard service fee waived — no payment collected'
    where id = v_payment.id;
  update public.armed_guard_enrollments set status = 'paid', discount_price_cents = 0,
    discount_code_fingerprint = p_fingerprint where id = v_enrollment.id;
  update public.cases set service_mode = 'concierge',
    stage = case when stage = 'lead' then 'signed_up_paid'::public.case_stage else stage end,
    stage_entered_at = case when stage = 'lead' then now() else stage_entered_at end
    where id = v_case.id;
  insert into public.tasks(case_id, title, description, priority, status)
    values (v_case.id, 'Review armed-guard enrollment with waived service fee',
      'Confirm application category and employer sponsorship. No service payment was collected. Do not share applicant information without required consent.', 1, 'open');
  insert into public.activity_log(actor, case_id, client_id, action, entity, entity_id, detail)
    values (p_profile_id, v_case.id, v_enrollment.client_id, 'armed_guard.fee_waived', 'payment', v_payment.id,
      jsonb_build_object('code_label', p_label, 'amount_cents', 0));
  return v_enrollment.id;
end $$;
revoke all on function public.redeem_guard_full_discount(uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function public.redeem_guard_full_discount(uuid, uuid, text, text) to service_role;
