-- The server action first confirms the Stripe session is expired and unpaid.
-- Compare the exact session under row locks so a concurrent checkout cannot be
-- disconnected, and never release or replace an existing discount claim.
create function public.reset_undiscounted_guard_checkout(
  p_payment_id uuid, p_profile_id uuid, p_expected_session_id text
) returns boolean language plpgsql security invoker set search_path = public as $$
declare
  v_payment public.payments%rowtype;
  v_enrollment public.armed_guard_enrollments%rowtype;
begin
  select * into v_payment from public.payments where id = p_payment_id for update;
  if not found then return false; end if;
  select * into v_enrollment from public.armed_guard_enrollments where payment_id = p_payment_id for update;
  if not found or v_enrollment.profile_id is distinct from p_profile_id
    or v_enrollment.case_id is distinct from v_payment.case_id
    or v_enrollment.client_id is distinct from v_payment.client_id
    or v_enrollment.status <> 'checkout_started'
    or v_enrollment.discount_code_fingerprint is not null
    or v_enrollment.discount_price_cents is not null
    or v_payment.brand <> 'gln' or v_payment.package_key <> 'armed_guard'
    or v_payment.currency <> 'usd' or v_payment.status <> 'pending'
    or v_payment.amount_cents <> 100000
    or p_expected_session_id is null
    or v_payment.stripe_session_id is distinct from p_expected_session_id then
    return false;
  end if;
  update public.payments set stripe_session_id = null, updated_at = clock_timestamp() where id = v_payment.id;
  update public.armed_guard_enrollments set status = 'pending' where id = v_enrollment.id;
  insert into public.activity_log(actor, case_id, client_id, action, entity, entity_id, detail)
    values (p_profile_id, v_enrollment.case_id, v_enrollment.client_id,
      'armed_guard.checkout_restarted', 'payment', v_payment.id, '{}'::jsonb);
  return true;
end $$;
revoke all on function public.reset_undiscounted_guard_checkout(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.reset_undiscounted_guard_checkout(uuid, uuid, text) to service_role;
