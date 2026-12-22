-- Keep the column and historical payment types for backwards compatibility.
update public.service_packages set deposit_cents = 0 where deposit_cents <> 0;
alter table public.payments alter column type set default 'full';
