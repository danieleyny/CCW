-- Reference invitations previously recorded only whether Resend accepted the
-- send request. That is not proof that the recipient's mail server accepted the
-- message. Persist the provider id and the latest delivery event so the portal
-- and staff console can distinguish queued, delivered, delayed, and failed mail.
alter table public.reference_requests
  add column if not exists resend_email_id text,
  add column if not exists email_delivery_status text not null default 'not_sent',
  add column if not exists email_delivery_updated_at timestamptz,
  add column if not exists email_delivery_detail text,
  add column if not exists email_last_attempt_at timestamptz;

alter table public.reference_requests
  drop constraint if exists reference_requests_email_delivery_status_check;

alter table public.reference_requests
  add constraint reference_requests_email_delivery_status_check
  check (
    email_delivery_status in (
      'not_sent',
      'skipped',
      'accepted',
      'scheduled',
      'sent',
      'delivered',
      'delayed',
      'opened',
      'clicked',
      'bounced',
      'complained',
      'failed',
      'suppressed'
    )
  );

-- Preserve the only historical fact we have. `emailed = true` means the
-- provider accepted the send, not that it was delivered.
update public.reference_requests
set
  email_delivery_status = case when emailed then 'accepted' else 'not_sent' end,
  email_delivery_updated_at = coalesce(sent_at, updated_at),
  email_last_attempt_at = sent_at
where email_delivery_status = 'not_sent'
  and sent_at is not null;

create unique index if not exists idx_reference_requests_resend_email_id
  on public.reference_requests (resend_email_id)
  where resend_email_id is not null;

comment on column public.reference_requests.resend_email_id is
  'Resend email id for the most recent invitation attempt. Used to reconcile signed webhook events.';
comment on column public.reference_requests.email_delivery_status is
  'Latest provider delivery state for the most recent invitation: accepted is not the same as delivered.';
comment on column public.reference_requests.email_delivery_detail is
  'Provider-supplied failure/delay detail, kept short for staff troubleshooting.';
