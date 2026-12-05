-- All values are derived by an authenticated server action from a server-only
-- promotion configuration. Locks prevent price changes racing a checkout.
create or replace function public.reserve_guard_checkout(
  p_payment_id uuid, p_profile_id uuid, p_fingerprint text, p_label text,
  p_price_cents integer, p_max_uses integer
) returns integer language plpgsql security invoker set search_path = public as $$
declare
  v_payment public.payments%rowtype;
  v_enrollment public.armed_guard_enrollments%rowtype;
  v_claim text;
begin
  select * into v_payment from public.payments where id = p_payment_id for update;
  if not found then raise exception 'payment not found'; end if;
  select * into v_enrollment from public.armed_guard_enrollments where payment_id = p_payment_id for update;
  if not found or v_enrollment.profile_id is distinct from p_profile_id
    or v_enrollment.case_id is distinct from v_payment.case_id
    or v_enrollment.client_id is distinct from v_payment.client_id
    or v_payment.brand <> 'gln' or v_payment.package_key <> 'armed_guard'
    or v_payment.currency <> 'usd' or v_payment.status <> 'pending'
    or v_enrollment.status not in ('pending', 'checkout_started') then
    raise exception 'invalid guard payment';
  end if;
  if v_enrollment.status = 'checkout_started' then
    if p_fingerprint is not null and p_fingerprint is distinct from v_enrollment.discount_code_fingerprint then
      raise exception 'checkout price already reserved';
    end if;
    return v_payment.amount_cents;
  end if;
  if v_payment.amount_cents <> 100000 or v_payment.stripe_session_id is not null then
    raise exception 'unexpected initial payment';
  end if;
  if p_fingerprint is not null then
    if p_fingerprint !~ '^[0-9a-f]{64}$' or p_label is null or p_price_cents is null
       or p_price_cents < 50 or p_price_cents >= 100000 or p_max_uses is null then
      raise exception 'invalid discount';
    end if;
    v_claim := public.claim_promo_code(p_fingerprint, p_label, v_enrollment.case_id, v_enrollment.client_id, p_max_uses);
    if v_claim not in ('claimed', 'existing') then raise exception 'discount unavailable'; end if;
    update public.payments set amount_cents = p_price_cents where id = v_payment.id;
    update public.armed_guard_enrollments set status = 'checkout_started',
      discount_code_fingerprint = p_fingerprint, discount_price_cents = p_price_cents where id = v_enrollment.id;
    return p_price_cents;
  end if;
  update public.armed_guard_enrollments set status = 'checkout_started' where id = v_enrollment.id;
  return 100000;
end $$;
revoke all on function public.reserve_guard_checkout(uuid, uuid, text, text, integer, integer) from public, anon, authenticated;
grant execute on function public.reserve_guard_checkout(uuid, uuid, text, text, integer, integer) to service_role;
