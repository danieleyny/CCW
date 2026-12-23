-- Run after the migrations on a local database. Everything is rolled back.
begin;
do $$
declare
  base text := 'insert into public.training_partner_leads(partner,place,lives,class_key,name,email,mobile,consent_text,consented_at,need,group_size,price_cents,location,address_line1,city,state,zip) values (''yad'',''nyc'',''in'',''nyc_first_resident'',''Test Person'',''test@example.test'',''2125550100'',''ok'',now(),%s)';
  bad text;
begin
  execute format(base, $q$'first','2',49900,'fidi',null,null,null,null$q$);
  execute format(base, $q$'first','5+',null,'yours','1 Test St','New York','NY','10001'$q$);
  execute format(base, $q$'renew',null,24900,'midwood',null,null,null,null$q$);
  foreach bad in array array[
    $q$'renew','5+',24900,'fidi',null,null,null,null$q$,
    $q$'first',null,59900,'fidi',null,null,null,null$q$,
    $q$'first','1',59900,'yours',null,null,null,null$q$,
    $q$'first','1',59900,'fidi','1 Test St','New York','NY','10001'$q$,
    $q$'first','1',0,'fidi',null,null,null,null$q$
  ] loop
    begin
      execute format(base, bad);
      raise exception 'accepted an impossible request: %', bad;
    exception when check_violation then null;
    end;
  end loop;
  if exists (select from public.training_partner_leads where not is_test or status <> 'new') then
    raise exception 'requests must start as new tests';
  end if;
  -- PL/pgSQL runs as the table owner, so check the privileges directly.
  if has_table_privilege('anon', 'public.training_partner_leads', 'select,insert,update,delete') then
    raise exception 'visitors must have no direct access';
  end if;
  if not (select relrowsecurity from pg_class where oid = 'public.training_partner_leads'::regclass) then
    raise exception 'row security is off';
  end if;
end $$;
rollback;
