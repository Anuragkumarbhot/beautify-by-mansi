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
