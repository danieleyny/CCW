-- Use a seeded test DB in a transaction, after the retirement migration.
select set_config('request.jwt.claim.sub',(select id::text from public.profiles where role='instructor' limit 1),true);
set local role authenticated;
do $$
begin
 if public.current_user_role() is distinct from 'instructor' then raise exception 'No test instructor'; end if;
 if exists(select from public.cases) or exists(select from public.clients) or exists(select from public.messages)
   or exists(select from public.documents) or exists(select from public.training_sessions)
   or exists(select from public.requirement_reviews) or exists(select from public.disclosures)
   or exists(select from public.notifications) or exists(select from public.engagements)
   or exists(select from public.profiles where id<>auth.uid())
   or has_table_privilege('authenticated','public.trainer_document_feed','select')
   or has_table_privilege('authenticated','public.instructor_offer_feed','select')
   then raise exception 'Retired role retained access'; end if;
end $$;
reset role;
select set_config('request.jwt.claim.sub',(select id::text from public.profiles where role='staff' limit 1),true);
set local role authenticated;
do $$ begin
 if not exists(select from public.cases) or not exists(select from public.training_sessions)
 then raise exception 'Staff lost access'; end if;
end $$;
reset role;
select set_config('request.jwt.claim.sub',(select profile_id::text from public.clients where profile_id is not null limit 1),true);
set local role authenticated;
do $$ begin
 if (select count(*) from public.clients) <> 1 or not exists(select from public.cases)
 then raise exception 'Client access changed'; end if;
end $$;
reset role;
