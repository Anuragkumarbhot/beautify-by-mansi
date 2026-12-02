-- Beautify by Mansi V2 — unread order status updates.
-- Apply after migration 015. Notification records remain private to each customer.

alter table public.order_status_events
  add column if not exists read_at timestamptz;

-- Baseline snapshots pre-date notifications, so treat them as already read.
update public.order_status_events
set read_at = created_at
where event_type = 'status_snapshot' and read_at is null;

create index if not exists order_status_events_unread_customer_idx
  on public.order_status_events(customer_user_id, created_at desc)
  where read_at is null;

comment on column public.order_status_events.read_at is
  'When the owning customer marked this in-account order update as read. Null means unread.';
