-- Private customer-owned collections for saved nail design concepts.
-- Apply after 012_v2_guest_booking_sessions.sql.
create table if not exists public.customer_nail_design_collections (
  user_id uuid primary key references auth.users(id) on delete cascade,
  designs jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint customer_nail_design_collections_array_check
    check (
      case
        when jsonb_typeof(designs) = 'array' then
          jsonb_array_length(designs) <= 20
          and octet_length(designs::text) <= 131072
        else false
      end
    )
);

alter table public.customer_nail_design_collections enable row level security;

drop policy if exists "Customers can read their own nail design collection"
  on public.customer_nail_design_collections;
create policy "Customers can read their own nail design collection"
  on public.customer_nail_design_collections
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Customers can create their own nail design collection"
  on public.customer_nail_design_collections;
create policy "Customers can create their own nail design collection"
  on public.customer_nail_design_collections
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Customers can update their own nail design collection"
  on public.customer_nail_design_collections;
create policy "Customers can update their own nail design collection"
  on public.customer_nail_design_collections
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Customers can delete their own nail design collection"
  on public.customer_nail_design_collections;
create policy "Customers can delete their own nail design collection"
  on public.customer_nail_design_collections
  for delete to authenticated
  using ((select auth.uid()) = user_id);

revoke all on public.customer_nail_design_collections from public, anon;
grant select, insert, update, delete
  on public.customer_nail_design_collections to authenticated;

comment on table public.customer_nail_design_collections is
  'One private JSONB design gallery per authenticated customer; capped at 20 entries and 128 KiB.';
