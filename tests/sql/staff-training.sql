-- Seeded local database, after migration. Roll back the fixtures.
do $$
declare c public.cases%rowtype; a uuid; d uuid;
begin
 select * into strict c from public.cases limit 1;
 select id into strict a from public.profiles where role='admin' limit 1;
 insert into public.documents(case_id,client_id,type,file_path) values(c.id,c.client_id,'training_cert','test-only') returning id into d;
 perform public.save_case_training(c.id,a,'schedule',current_date,null,null,null,null);
 begin
   perform public.save_case_training((select id from public.cases where id<>c.id limit 1),a,'complete',current_date-1,current_date+180,'School',d,'test');
   raise exception 'incorrect case accepted';
 exception when others then if sqlerrm <> 'Check certificate and date' then raise; end if; end;
 perform public.save_case_training(c.id,a,'complete',current_date-1,current_date+180,'School',d,'test');
 perform public.save_case_training(c.id,null,'intake',null,null,null,null,null);
 if not exists(select from public.cases where id=c.id and training_completed_on=current_date-1 and training_recorded_by=a and training_scheduled_on is null) then raise exception 'date lost'; end if;
 if exists(select from public.documents where id=d and status::text='approved') then raise exception 'premature approval'; end if;
end $$;
