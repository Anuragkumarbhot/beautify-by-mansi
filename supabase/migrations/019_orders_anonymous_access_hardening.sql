-- Beautify by Mansi V2 — close inherited anonymous table privileges on orders.
-- Apply after migration 018. Customer order reads remain authenticated and owner-scoped by RLS.

revoke all on public.orders from public, anon;
revoke insert, update, delete on public.orders from authenticated;
grant select on public.orders to authenticated;
grant all on public.orders to service_role;

comment on table public.orders is
  'Customer order requests. Anonymous table access is revoked; authenticated reads are owner-scoped by RLS. Server-calculated catalogue prices; no payment is collected by this workflow.';
