-- Beautify by Mansi V2 — delivery fulfilment tracking.
-- Apply after migration 016. No courier API integration is assumed.

alter table public.orders
  add column if not exists delivery_status text not null default 'not_applicable',
  add column if not exists courier_name text not null default '',
  add column if not exists tracking_reference text not null default '',
  add column if not exists tracking_url text not null default '',
  add column if not exists dispatched_at timestamptz,
  add column if not exists delivered_at timestamptz;

update public.orders
set delivery_status = 'pending'
where fulfilment_type = 'delivery'
  and delivery_status = 'not_applicable';

alter table public.orders
  drop constraint if exists orders_delivery_status_check,
  drop constraint if exists orders_courier_name_length_check,
  drop constraint if exists orders_tracking_reference_length_check,
  drop constraint if exists orders_tracking_url_https_check;

alter table public.orders
  add constraint orders_delivery_status_check
    check (delivery_status in ('not_applicable','pending','dispatched','delivered')),
  add constraint orders_courier_name_length_check
    check (char_length(courier_name) <= 80),
  add constraint orders_tracking_reference_length_check
    check (char_length(tracking_reference) <= 120),
  add constraint orders_tracking_url_https_check
    check (tracking_url = '' or tracking_url ~* '^https://');

create index if not exists orders_delivery_tracking_idx
  on public.orders(delivery_status, dispatched_at desc)
  where fulfilment_type = 'delivery';

comment on column public.orders.delivery_status is
  'Delivery-only fulfilment state; separate from the studio order workflow and payment status.';
comment on column public.orders.tracking_url is
  'Optional HTTPS courier tracking URL. A blank value means no tracking link was supplied.';
