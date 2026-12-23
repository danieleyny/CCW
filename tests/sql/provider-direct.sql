-- Run in a local transaction after applying the migration.
do $$
declare cid uuid; rid uuid;
begin
 insert into public.training_classes(slug,title,sessions,location_public,price_cents,status,instructor_name,vendor_company,capacity)
 values(gen_random_uuid()::text,'Fixture','[{"date":"2099-01-02","start":"10:00"}]','NY',57500,'open','Example','Fixture',1) returning id into cid;
 insert into public.training_registrations(class_id,first_name,last_name,email,mobile_phone,created_at)
 values(cid,'Example','One','first@example.test','2125550100',now()-interval '2 days') returning id into rid;
 delete from public.training_registrations where class_id=cid and status='pending_payment' and created_at<now()-interval '1 day';
 assert (select status='requested' and amount_cents is null from public.training_registrations where id=rid);
 begin
 insert into public.training_registrations(class_id,first_name,last_name,email,mobile_phone)
 values(cid,'Example','One','First@example.test','2125550100');
 raise exception 'duplicate accepted';
 exception when unique_violation then null; end;
 insert into public.training_registrations(class_id,first_name,last_name,email,mobile_phone)
 values(cid,'Example','Two','second@example.test','2125550101');
 update public.training_registrations set status='introduced' where class_id=cid;
 update public.training_registrations set status='confirmed' where id=rid;
 begin
 update public.training_registrations set status='confirmed' where class_id=cid and id<>rid;
 raise exception 'over capacity' using errcode='23514';
 exception when raise_exception then assert sqlerrm='Class full'; end;
 insert into public.training_waitlist(class_id,email) values(cid,'other@example.test');
 delete from public.training_classes where id=cid;
end $$;
