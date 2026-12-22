-- Preserve records. A newly active assignment, payment, or booking needs owner review.
do $$
begin
  if exists(select from public.engagements where status='active')
     or exists(select from public.bookings where ends_at>=now() and status <> 'cancelled')
     or exists(select from public.payments where booking_id is not null and status='pending')
     or exists(select from public.case_offers where status in ('open','matched'))
    then raise exception 'Recheck outstanding trainer work before retirement'; end if;
end $$;

-- Restrictive policies are ANDed with the existing client/staff policies.
-- Retain access to one's own profile for the dashboard's closure redirect.
do $$
declare t record;
begin
  for t in select schemaname,tablename from pg_tables
    where schemaname='public' and rowsecurity and tablename not in
      ('profiles','requirements','jurisdiction_profiles','fees','service_packages','spatial_ref_sys','public_blog_posts')
  loop
    execute format('create policy retired_instructor_block on %I.%I as restrictive for all to authenticated
      using ((select public.current_user_role()) is distinct from ''instructor'')
      with check ((select public.current_user_role()) is distinct from ''instructor'')',t.schemaname,t.tablename);
  end loop;
end $$;
create policy retired_instructor_profile on public.profiles as restrictive for all to authenticated
  using ((select public.current_user_role()) is distinct from 'instructor' or id=(select auth.uid()))
  with check ((select public.current_user_role()) is distinct from 'instructor');
create policy retired_instructor_storage on storage.objects as restrictive for all to authenticated
  using ((select public.current_user_role()) is distinct from 'instructor')
  with check ((select public.current_user_role()) is distinct from 'instructor');

-- Retired definer views and entry points must not bypass the base table policies.
revoke all on public.trainer_case_scope, public.trainer_requirement_feed, public.trainer_roster_progress,
 public.trainer_document_feed, public.applicant_interest_feed, public.instructor_offer_feed,
 public.public_instructor_directory from public, anon, authenticated;
do $$
declare f regprocedure;
begin
  for f in select oid::regprocedure from pg_proc where pronamespace='public'::regnamespace
    and proname in ('accept_offer','express_interest','choose_instructor','mark_instructor_feed_seen',
      'trainer_review_requirement','instructors_within_radius')
  loop execute format('revoke execute on function %s from public,anon,authenticated',f); end loop;
end $$;
