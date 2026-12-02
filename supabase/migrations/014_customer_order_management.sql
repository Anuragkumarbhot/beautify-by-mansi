-- Beautify by Mansi V2 — customer-owned online order records.
-- Apply after migration 013. Payment collection remains disabled.

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  reference text not null default ('BBM-ORD-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10))),
  idempotency_key uuid,
  customer_user_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  customer_name text not null check (char_length(customer_name) between 1 and 80),
  customer_phone text not null check (char_length(customer_phone) between 7 and 20),
  customer_email text not null default '' check (char_length(customer_email) <= 254),
  order_type text not null check (order_type in ('nail_product','makeup_service','mixed')),
  items jsonb not null check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) between 1 and 30),
  subtotal integer not null check (subtotal >= 0),
  discount integer not null default 0 check (discount >= 0),
  total integer not null check (total >= 0),
  currency text not null default 'INR' check (currency = 'INR'),
  fulfilment_type text not null default 'not_set' check (fulfilment_type in ('delivery','studio','venue','not_set')),
  delivery_address text not null default '' check (char_length(delivery_address) <= 500),
  event_date date,
  event_location text not null default '' check (char_length(event_location) <= 160),
  customer_notes text not null default '' check (char_length(customer_notes) <= 1000),
  order_status text not null default 'New' check (order_status in ('New','Contacted','Confirmed','In Progress','Ready','Completed','Cancelled')),
  payment_status text not null default 'Not Started' check (payment_status in ('Not Started','Pending','Paid','Failed','Refunded')),
  payment_provider text not null default 'none' check (payment_provider in ('none','razorpay')),
  payment_reference text not null default '' check (char_length(payment_reference) <= 160),
  source text not null default 'website' check (source in ('website','whatsapp','admin'))
);

alter table public.orders
  add column if not exists reference text,
  add column if not exists idempotency_key uuid,
  add column if not exists customer_user_id uuid references auth.users(id) on delete set null,
  add column if not exists updated_at timestamptz not null default now();

update public.orders
set reference = 'BBM-ORD-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10))
where reference is null or btrim(reference) = '';

alter table public.orders
  alter column reference set default ('BBM-ORD-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10))),
  alter column reference set not null;

create unique index if not exists orders_reference_unique_idx on public.orders(reference);
create unique index if not exists orders_idempotency_key_unique_idx
  on public.orders(customer_user_id, idempotency_key) where idempotency_key is not null;
create index if not exists orders_customer_created_idx
  on public.orders(customer_user_id, created_at desc) where customer_user_id is not null;

create or replace function public.set_customer_order_updated_at()
returns trigger language plpgsql set search_path = ''
as $function$
begin
  new.updated_at := pg_catalog.now();
  return new;
end;
$function$;

drop trigger if exists customer_orders_updated_at on public.orders;
create trigger customer_orders_updated_at
before update on public.orders
for each row execute function public.set_customer_order_updated_at();

alter table public.orders enable row level security;
drop policy if exists "Public can submit orders" on public.orders;
revoke insert on public.orders from anon, authenticated;
grant select on public.orders to authenticated;
grant all on public.orders to service_role;

drop policy if exists "Customers read own orders" on public.orders;
create policy "Customers read own orders"
on public.orders for select to authenticated
using (customer_user_id = (select auth.uid()));

comment on table public.orders is 'Customer order requests. Server-calculated catalogue prices; no payment is collected by this workflow.';
comment on column public.orders.customer_user_id is 'Supabase Auth owner for customer order-history reads.';
comment on column public.orders.idempotency_key is 'Customer-scoped request key used to prevent duplicate submissions.';


-- Extend the private API limiter with a separate customer-order bucket.
alter table public.api_rate_limit_buckets
  drop constraint if exists api_rate_limit_buckets_scope_check;
alter table public.api_rate_limit_buckets
  add constraint api_rate_limit_buckets_scope_check
  check (scope in (
    'booking_availability',
    'booking_create',
    'booking_guest_read',
    'booking_guest_cancel',
    'customer_order_create'
  ));

create or replace function public.consume_api_rate_limit(
  p_client_ip inet,
  p_scope text,
  p_limit integer,
  p_window_seconds integer
)
returns table (allowed boolean, retry_after_seconds integer, remaining integer)
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_now timestamptz := clock_timestamp();
  v_window_started_at timestamptz;
  v_request_count integer;
  v_retry_after integer;
begin
  if p_client_ip is null
    or p_scope is null
    or p_scope not in (
      'booking_availability',
      'booking_create',
      'booking_guest_read',
      'booking_guest_cancel',
      'customer_order_create'
    )
    or p_limit is null or p_limit < 1 or p_limit > 120
    or p_window_seconds is null or p_window_seconds < 1 or p_window_seconds > 3600 then
    raise exception using errcode = '22023', message = 'INVALID_RATE_LIMIT_REQUEST';
  end if;

  insert into public.api_rate_limit_buckets as current_bucket (
    client_ip, scope, window_started_at, request_count
  ) values (p_client_ip, p_scope, v_now, 1)
  on conflict (client_ip, scope) do update
  set
    window_started_at = case
      when current_bucket.window_started_at + make_interval(secs => p_window_seconds) <= v_now
      then v_now else current_bucket.window_started_at end,
    request_count = case
      when current_bucket.window_started_at + make_interval(secs => p_window_seconds) <= v_now
      then 1 else current_bucket.request_count + 1 end
  returning current_bucket.window_started_at, current_bucket.request_count
  into v_window_started_at, v_request_count;

  delete from public.api_rate_limit_buckets
  where window_started_at < v_now - interval '2 days';

  v_retry_after := greatest(
    1,
    ceil(extract(epoch from (
      v_window_started_at + make_interval(secs => p_window_seconds) - v_now
    )))::integer
  );

  return query
  select
    v_request_count <= p_limit,
    case when v_request_count <= p_limit then 0 else v_retry_after end,
    greatest(0, p_limit - v_request_count);
end;
$function$;

revoke all on function public.consume_api_rate_limit(inet, text, integer, integer)
  from public, anon, authenticated;
grant execute on function public.consume_api_rate_limit(inet, text, integer, integer)
  to service_role;
