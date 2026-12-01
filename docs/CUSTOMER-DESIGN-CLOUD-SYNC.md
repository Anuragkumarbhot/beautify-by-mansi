# Customer design cloud sync

Milestone 15 adds account-based sync for the virtual nail design gallery.

## Data model and privacy

- Migration: `supabase/migrations/013_customer_nail_design_collections.sql`
- One JSONB collection row per Supabase Auth user.
- The database constraint caps each gallery at 20 records and 128 KiB.
- Row Level Security is enabled. Every SELECT, INSERT, UPDATE and DELETE policy checks that `auth.uid() = user_id`.
- Anonymous/public roles have no table grants. The V2 app accesses the table using the signed-in customer's verified access token; no service-role key is used for customer gallery reads or writes.
- Access and refresh tokens are stored in HttpOnly, SameSite=Lax cookies. The browser never receives either token.

## Enable the feature

1. Confirm the V2 deployment uses `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` for the intended Supabase project.
2. Enable the Email provider in Supabase Authentication and configure the production Site URL / redirect URLs.
3. Apply migration 013 after migration 012 in the **same project used by the V2 deployment**.
4. Test with two distinct customer accounts. Account A must not read, update or replace account B's collection.
5. Test sign-up with email confirmation enabled. A new customer confirms their email and then signs in through the virtual store.
6. Test sign-out, expired access-token refresh, empty gallery sync, and a merge containing more than 20 unique designs.

## Merge behaviour

The sync action merges the device gallery and account gallery by the stable BBM design reference derived from product ID and customization. For duplicate references, the most recently saved record wins. The newest 20 unique records are retained. A sync writes the merged collection back to the signed-in account and this device.

Local-only use remains available without an account. Creating, renaming or deleting a saved design still updates the local gallery; when signed in, the current collection is also sent to the account API.

## Deployment boundary

The migration is committed but is **not applied automatically** by this change. The connected Supabase tool currently reports an inactive project whose reference does not match the repository's configured project URL, so no live database change was made. Confirm the intended active project before applying migration 013. Set the two public environment variables in the V2 deployment; never expose a service-role or secret key to the browser.
