alter table public.training_registrations
  drop constraint training_registrations_status_check,
  add constraint training_registrations_status_check check (status in
    ('requested','introduced','confirmed','cancelled','pending_payment','paid','enrolled','refunded')),
  alter column status set default 'requested',
  add column note text check (length(note) <= 500),
  alter column dob drop not null,
  alter column gender drop not null,
  alter column address1 drop not null,
  alter column city drop not null,
  alter column state drop not null,
  alter column zip drop not null,
  alter column us_citizen drop not null,
  alter column experience drop not null,
  alter column background drop not null,
  alter column emergency_name drop not null,
  alter column emergency_phone drop not null,
  alter column agreed_terms_at drop not null,
  alter column agreed_terms_version drop not null,
  alter column amount_cents drop not null;

create unique index training_one_request_per_email
  on public.training_registrations(class_id,lower(trim(email)));

-- Serialize staff confirmations with new requests on the same course.
create function public.guard_training_capacity() returns trigger language plpgsql
set search_path = '' as $$
declare course public.training_classes%rowtype;
begin
  if new.status not in ('requested','confirmed') then return new; end if;
  select * into strict course from public.training_classes where id=new.class_id for update;
  if new.status='requested' and (course.status <> 'open' or course.registration_closes_at <= now()
    or not coalesce((select min(((s->>'date') || ' ' || (s->>'start'))::timestamp at time zone 'America/New_York')
       from jsonb_array_elements(course.sessions) s) > now(),false))
  then raise exception 'Class closed'; end if;
  if course.capacity is not null and course.capacity <=
     (select count(*) from public.training_registrations where class_id=new.class_id and status='confirmed' and id<>new.id)
  then raise exception 'Class full'; end if;
  return new;
end $$;
create trigger training_capacity before insert or update of status,class_id on public.training_registrations
for each row execute function public.guard_training_capacity();
