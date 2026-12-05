-- Idempotent fulfillment called only after signature, metadata, amount and
-- session checks in the Stripe webhook. Never trust a browser return URL.
create or replace function public.fulfill_guard_payment(
  p_payment_id uuid, p_session_id text, p_payment_intent text
) returns uuid language plpgsql security invoker set search_path = public as $$
declare
  v_payment public.payments%rowtype;
  v_enrollment public.armed_guard_enrollments%rowtype;
  v_case public.cases%rowtype;
begin
  select * into v_payment from public.payments where id = p_payment_id for update;
  if not found then raise exception 'payment not found'; end if;
  select * into v_enrollment from public.armed_guard_enrollments where payment_id = p_payment_id for update;
  if not found then raise exception 'enrollment not found'; end if;
  select * into v_case from public.cases where id = v_enrollment.case_id for update;
  if not found or v_payment.case_id is distinct from v_enrollment.case_id
    or v_payment.client_id is distinct from v_enrollment.client_id
    or v_case.client_id is distinct from v_enrollment.client_id
    or v_payment.stripe_session_id is distinct from p_session_id
    or v_payment.currency <> 'usd'
    or (v_payment.amount_cents <> 100000 and (
      v_payment.amount_cents between 50 and 99999
      and v_enrollment.discount_price_cents = v_payment.amount_cents
      and v_enrollment.discount_code_fingerprint is not null
      and exists (select 1 from public.promo_code_claims p
        where p.code_fingerprint = v_enrollment.discount_code_fingerprint
          and p.case_id = v_enrollment.case_id and p.client_id = v_enrollment.client_id)
    ) is not true)
    or v_payment.brand <> 'gln' or v_payment.package_key <> 'armed_guard'
    or v_case.brand is distinct from 'gln' then
    raise exception 'guard payment mismatch';
  end if;
  if v_payment.status = 'paid' and v_enrollment.status = 'paid' then return v_enrollment.id; end if;
  if v_case.license_track is distinct from 'sponsored_unresolved'
    or (v_case.service_mode is not null and v_case.service_mode <> 'concierge') then
    raise exception 'guard case changed before payment fulfillment';
  end if;
  if v_payment.status <> 'pending' or v_enrollment.status not in ('pending', 'checkout_started') then
    raise exception 'guard payment cannot be fulfilled';
  end if;
  update public.payments set status = 'paid', paid_at = now(), stripe_payment_intent = p_payment_intent where id = v_payment.id;
  update public.armed_guard_enrollments set status = 'paid' where id = v_enrollment.id;
  update public.cases set service_mode = 'concierge' where id = v_case.id;
  insert into public.tasks(case_id, title, description, priority, status)
    values (v_case.id, 'Review paid armed-guard enrollment',
      'Confirm the appropriate application category and employer sponsorship. Do not share applicant information with an employer without required consent.', 1, 'open');
  insert into public.activity_log(case_id, client_id, action, entity, entity_id, detail)
    values (v_case.id, v_enrollment.client_id, 'armed_guard.payment_confirmed', 'payment', v_payment.id,
      jsonb_build_object('stripe_session_id', p_session_id));
  return v_enrollment.id;
end $$;
revoke all on function public.fulfill_guard_payment(uuid, text, text) from public, anon, authenticated;
grant execute on function public.fulfill_guard_payment(uuid, text, text) to service_role;
