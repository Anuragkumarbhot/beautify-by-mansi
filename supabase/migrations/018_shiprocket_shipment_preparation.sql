-- Beautify by Mansi V2 — structured delivery and parcel preparation.
-- Apply after migration 017. This prepares shipment data; it does not call Shiprocket.

alter table public.orders
  add column if not exists delivery_address_line1 text not null default '',
  add column if not exists delivery_address_line2 text not null default '',
  add column if not exists delivery_city text not null default '',
  add column if not exists delivery_state text not null default '',
  add column if not exists delivery_postal_code text not null default '',
  add column if not exists delivery_country text not null default 'India',
  add column if not exists parcel_weight_grams integer,
  add column if not exists parcel_length_cm numeric(7,2),
  add column if not exists parcel_width_cm numeric(7,2),
  add column if not exists parcel_height_cm numeric(7,2);

alter table public.orders
  drop constraint if exists orders_delivery_address_line1_length_check,
  drop constraint if exists orders_delivery_address_line2_length_check,
  drop constraint if exists orders_delivery_city_length_check,
  drop constraint if exists orders_delivery_state_length_check,
  drop constraint if exists orders_delivery_postal_code_check,
  drop constraint if exists orders_delivery_country_check,
  drop constraint if exists orders_parcel_weight_check,
  drop constraint if exists orders_parcel_dimensions_check,
  drop constraint if exists orders_parcel_measurements_complete_check;

alter table public.orders
  add constraint orders_delivery_address_line1_length_check
    check (char_length(delivery_address_line1) <= 160),
  add constraint orders_delivery_address_line2_length_check
    check (char_length(delivery_address_line2) <= 160),
  add constraint orders_delivery_city_length_check
    check (char_length(delivery_city) <= 80),
  add constraint orders_delivery_state_length_check
    check (char_length(delivery_state) <= 80),
  add constraint orders_delivery_postal_code_check
    check (delivery_postal_code = '' or delivery_postal_code ~ '^[0-9]{6}$'),
  add constraint orders_delivery_country_check
    check (delivery_country = 'India'),
  add constraint orders_parcel_weight_check
    check (parcel_weight_grams is null or parcel_weight_grams between 1 and 30000),
  add constraint orders_parcel_dimensions_check
    check (
      (parcel_length_cm is null or parcel_length_cm between 1 and 120)
      and (parcel_width_cm is null or parcel_width_cm between 1 and 120)
      and (parcel_height_cm is null or parcel_height_cm between 1 and 120)
    ),
  add constraint orders_parcel_measurements_complete_check
    check (
      (parcel_weight_grams is null and parcel_length_cm is null and parcel_width_cm is null and parcel_height_cm is null)
      or
      (parcel_weight_grams is not null and parcel_length_cm is not null and parcel_width_cm is not null and parcel_height_cm is not null)
    );

create index if not exists orders_shiprocket_preparation_idx
  on public.orders(fulfilment_type, order_status, created_at desc)
  where fulfilment_type = 'delivery';

comment on column public.orders.delivery_postal_code is
  'Indian six-digit destination PIN code collected for shipping preparation.';
comment on column public.orders.parcel_weight_grams is
  'Packed parcel weight measured by studio staff; null until packing is measured.';
comment on column public.orders.parcel_length_cm is
  'Packed parcel length in centimetres, measured by studio staff.';
