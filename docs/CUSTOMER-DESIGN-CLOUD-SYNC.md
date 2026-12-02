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


## 4. Customer email confirmation and password recovery

The V2 customer account flow uses a server-side verification callback so access and refresh tokens are written directly to HttpOnly cookies rather than exposed in the browser URL fragment.

In Supabase **Authentication → URL Configuration**, set the Site URL to the production V2 web origin. Then update the **Confirm signup** email template to use this app callback:

```html
<a href="{{ .SiteURL }}/api/customer-account/verify?token_hash={{ .TokenHash }}&type=email">
  Confirm your Beautify by Mansi account
</a>
```

Update the **Reset password** email template:

```html
<a href="{{ .SiteURL }}/api/customer-account/verify?token_hash={{ .TokenHash }}&type=recovery">
  Reset your Beautify by Mansi password
</a>
```

The verification callback accepts only the `email`, `signup` and `recovery` OTP types and redirects to fixed same-origin app paths. Recovery links open `/account/recovery`; the page verifies the HttpOnly session before showing the new-password form. The reset link is single-use and time-limited according to Supabase Auth settings.

The virtual-store account panel now includes **Forgot password?**. The API returns a generic recovery response to avoid revealing whether an email address has an account. The new password is updated only after the server verifies the customer's session through Supabase Auth.

After editing the email templates, test a real sign-up confirmation and password recovery using two test accounts before enabling customer access publicly. The app code cannot change the email templates or the Auth Site URL by itself.


## 5. Customer account dashboard — Milestone 17

The `/account` page now shows the signed-in customer's email, account ID preview and editable display name. The display name is stored in Supabase Auth user metadata (`full_name`); the email address is read-only in this dashboard.

The account dashboard loads the local browser gallery and, when available, the authenticated cloud gallery separately. It supports:
- JSON export containing the account display details and both available design collections.
- CSV export of saved designs, including their source (device or cloud), product ID, saved date and customization summary.
- Clearing the local device gallery without affecting the cloud collection.
- Deleting the cloud design collection through a verified customer session and the existing owner-only RLS policy.
- Signing out of the account.

Privacy controls deliberately delete only nail-design gallery records. They do not delete the customer's Supabase Auth account, orders, bookings or other business records. Account closure and full record-erasure workflows are not implemented by this milestone.


## 6. Customer activity center — Milestone 18

The `/account/activity` page displays appointment records that the signed-in account is authorized to read. The query uses the authenticated customer's verified JWT and the existing owner-only appointment RLS policy; it does not search bookings by email address or phone number.

When an appointment is created while the customer is signed in, the booking API now calls `create_appointment_booking` with that customer's JWT. The database function derives `customer_user_id` from `auth.uid()`, linking the booking to the account. Guest booking creation continues to use the server-side service-role path and the existing private guest-management cookie.

A guest appointment may also appear separately when its private management cookie is available in the same browser. The existing guest booking manage route remains the only cancellation control in this milestone; older account-linked appointments display their recorded status without a new cancellation action.

The activity center separates upcoming confirmed appointments from past or inactive appointments and displays service snapshots, appointment time, location type and status.

### Known order and notification boundaries

The current press-on cart creates a WhatsApp enquiry and does not insert a row into `public.orders`. Therefore there is no honest customer order history to display yet. The activity center explicitly explains this limitation rather than reading admin-only order data or attempting unsafe email-based matching.

The page displays the current recorded appointment status as an in-app activity update. Email, SMS and push notification delivery are not configured by this milestone.


## 7. Online order management — Milestone 19

Migration: `supabase/migrations/014_customer_order_management.sql`.

### Customer checkout and order ownership
- Customer order submission requires a signed-in Beautify by Mansi account.
- The server validates product IDs against `apps/web/src/features/catalogue/products.ts`, calculates line totals using the server catalogue and creates immutable item snapshots. Browser-supplied price, discount, total, payment state and order status are not trusted.
- A customer-scoped idempotency key prevents retry requests from creating duplicate order records.
- New website orders receive a generated `BBM-ORD-` reference, status `New`, payment status `Not Started`, payment provider `none` and source `website`.
- The verified Supabase user ID is saved as `customer_user_id`. Customer history reads use the customer's JWT and owner-only RLS.
- Orders are requests. The studio must confirm availability, fulfilment and final details.

### Staff workflow
- `/staff/orders` provides a private owner/manager queue using the existing appointment staff-membership check.
- Allowed transitions: New → Contacted/Confirmed; Contacted → Confirmed; Confirmed → In Progress; In Progress → Ready; Ready → Completed. Open states may also be Cancelled. Completed and Cancelled are terminal.
- Manager-only server endpoints control status changes. Browser/customer roles cannot write order status.
- Staff status changes do not alter payment status.

### Payment and legacy data
- No payment is collected and no order is marked Paid. Razorpay checkout and webhook verification remain future work.
- Legacy orders without `customer_user_id` remain available to authorised staff but are not automatically matched to accounts by phone or email.
- Migration 014 is committed only; it has not been applied to a live Supabase project. Apply it to the exact V2 Supabase project after confirming the target.


## 8. Customer order status updates — Milestone 20

Migration: `supabase/migrations/015_customer_order_status_events.sql`.

- Adds a customer-readable `order_status_events` history table linked to each order and its authenticated owner.
- Database triggers write an `order_placed` event when a signed-in customer order is inserted and a `status_changed` event only when the stored order status actually changes.
- The history is generated by the database. Authenticated customers have SELECT access only to events linked to their own order; customer roles cannot insert, edit or delete event content.
- Existing account-linked orders receive a `status_snapshot` at their latest recorded update time. The previous schema did not retain historical transitions, so earlier status changes cannot be reconstructed.
- `/account/orders` now shows a chronological status timeline for each order. The endpoint embeds the event history in the customer's existing JWT/RLS-scoped order query.
- No outbound email, SMS, WhatsApp or push delivery is configured. These are in-account order updates only.

### Milestone 20 deployment boundary

- Migration 015 is committed but is not applied to a live Supabase project.
- Apply migration 015 after migration 014 in the exact Supabase project used by the V2 deployment. Until then, the nested status-event relation will not be available in the live database.
- This milestone does not collect payment, send external notifications or change the order status workflow.


## 9. Unread customer order updates — Milestone 21

Migration: `supabase/migrations/016_customer_order_notification_read_state.sql`.

- Adds a nullable `read_at` timestamp to order status events. A null value means that the customer has not yet marked the event as read.
- Baseline `status_snapshot` records are marked read during migration because they describe pre-existing state, not a newly delivered update. New order and status-change events remain unread.
- The customer order page calculates an unread update count, highlights unread timeline entries and offers a **Mark all as read** action.
- The mark-read endpoint requires a same-origin request and a verified customer session. It updates only unread events whose `customer_user_id` matches the authenticated user.
- Customers still have no direct table write permission. The server performs the narrow `read_at` update after verifying the session; event status, order ownership and event content are not accepted from the browser.

### Milestone 21 deployment boundary

- Migration 016 is committed but has not been applied to a live Supabase project.
- Apply migration 016 after migration 015 in the exact V2 Supabase project. Until then, unread counters and the mark-read action cannot operate against the live database.
- This is an in-account read-state feature only. It does not send email, WhatsApp, SMS or push messages.


## 10. Delivery fulfilment tracking — Milestone 22

Migration: `supabase/migrations/017_order_delivery_tracking.sql`.

- Adds a delivery-only state separate from the order workflow and payment status: Pending dispatch → Dispatched → Delivered.
- Stores courier name, tracking reference, optional HTTPS tracking URL, dispatch timestamp and delivery timestamp.
- Existing delivery orders are initialized to Pending dispatch; studio-pickup orders are marked not applicable.
- Active studio owners/managers can record courier details and advance delivery state from `/staff/orders`. Dispatch requires a courier name and tracking reference. Delivered is terminal.
- Customers can see delivery status, courier, tracking reference and recorded timestamps in `/account/orders`; the external tracking link is displayed only when it uses HTTPS.
- The tracking endpoint is manager-only, restricted to delivery orders and uses a conditional update to prevent concurrent stale status changes.

### Milestone 22 deployment boundary

- Migration 017 is committed but has not been applied to a live Supabase project. Apply it after migration 016 in the exact V2 Supabase project.
- No carrier API, live parcel-location feed, courier webhook or customer email/WhatsApp/SMS delivery is integrated. The tracking link and reference are manually supplied by studio staff.
- Payment status and the existing order-status transition workflow are unchanged.


## 11. Shiprocket courier hand-off — Milestone 23

The staff delivery form now defaults the courier field to **Shiprocket** for new delivery records and documents the required manual hand-off.

### Current workflow

1. Confirm the customer's order and delivery address with the customer.
2. Create/book the parcel in the Shiprocket account using the verified recipient and pickup details.
3. Review the shipment details and package information in Shiprocket, then generate the shipment label/AWB and arrange pickup.
4. Copy the AWB/tracking reference, courier name and the HTTPS tracking URL from the Shiprocket shipment record.
5. In the V2 studio queue at `/staff/orders`, save courier **Shiprocket**, the AWB and tracking URL. Keep the website delivery state as Pending until the parcel is physically handed to the courier.
6. After handover, set the V2 delivery state to Dispatched. The customer can then see the courier, AWB, delivery state and tracking link in `/account/orders`.

### Automation boundary

This is a manual Shiprocket hand-off, not a Shiprocket API integration. The website does not create Shiprocket shipments, generate labels, select a courier, book pickups, poll tracking scans or receive carrier webhooks. Studio staff must obtain the real AWB from Shiprocket; the website must never invent one.

Automatic shipment booking is not enabled because the current order record stores the delivery address as one free-text field and does not capture validated address components (including postal code, city and state) or package weight/dimensions. Before enabling Shiprocket API booking, add and validate those fields, define a verified pickup location and package defaults, and introduce an explicit manager-only **Book shipment** action with idempotency and auditable failure handling. Do not auto-book on order creation or customer checkout.

Shiprocket API endpoints, credentials and webhook verification must be implemented against the current Shiprocket API documentation before enabling live API calls. Never put Shiprocket credentials in browser code, source control or customer-visible responses. Store secrets only in the V2 hosting platform's server-side environment settings.

The website's existing order/payment state is unchanged. A saved AWB is not proof that the parcel has been picked up, and a tracking URL does not guarantee a live tracking feed.


## 12. Structured delivery details and parcel preparation — Milestone 24

Migration: `supabase/migrations/018_shiprocket_shipment_preparation.sql`.

### Customer checkout
- Home delivery checkout captures address line 1, optional line 2, city, state and a six-digit Indian PIN code.
- The server validates the structured fields and derives the legacy display address from those verified fields. Studio pickup does not accept delivery-address data.
- The authenticated customer order history shows the structured destination address for that customer's own order.

### Studio parcel preparation
- Active owners/managers can record packed weight in grams and outer length, width and height in centimetres from `/staff/orders`.
- Weight range: 1–30,000 g. Each dimension: 1–120 cm, with at most one decimal place.
- All four parcel measurements are saved together. The API refuses incomplete, invalid, non-delivery or cancelled-order parcel updates.
- Parcel fields remain private to the manager order queue; customer order history does not expose them.

### Shiprocket boundary
- These fields prepare the data required for a future shipment-booking integration. The manager must measure the actual packed parcel and verify the recipient's address before using Shiprocket.
- No Shiprocket credentials, API calls, shipping label, pickup booking, courier selection, tracking polling or webhook has been added. The AWB remains manually sourced from Shiprocket.
- Migration 018 is committed only and must be applied after migration 017 in the exact V2 Supabase project. Existing free-text delivery addresses remain available for staff review but are not silently converted into structured address components.


## 13. Shiprocket booking readiness gate — Milestone 25

- Adds a manager-only read endpoint at `GET /api/staff/orders/[id]/shiprocket-readiness`.
- Checks that an order is a non-cancelled home-delivery order in Pending dispatch state.
- Checks structured Indian recipient address, six-digit PIN code, packed weight and all three outer parcel dimensions.
- The staff order queue can run this check and displays missing information without sending recipient data to the browser beyond the already manager-visible order record.
- A ready result means only **ready for manual booking in Shiprocket**. The endpoint performs no outbound request and cannot create a label, AWB or pickup.
- API booking is explicitly disabled. Provider endpoints, authentication contract, webhook signature verification and label/manifest responses must be verified against Shiprocket's current API documentation before a live adapter is implemented.


## 14. Provider-neutral shipping adapter boundary — Milestone 26

- Adds a provider-neutral TypeScript contract for a future carrier adapter and a gateway that accepts an adapter only through explicit dependency injection.
- The booking input requires the order reference, a stable idempotency key, structured Indian destination details and actual packed parcel measurements.
- The gateway validates the input before invoking an adapter and normalizes its result to provider shipment ID plus optional tracking and label references. Any returned tracking or label URL must use HTTPS.
- If no adapter is injected, the gateway fails closed with `SHIPPING_INTEGRATION_DISABLED`. It does not select a provider from environment variables or activate a mock implementation in production.
- Tests use an in-memory fake adapter only. They cover the disabled state, input validation, idempotency-key forwarding, response normalization and rejection of non-HTTPS links.
- This is an integration boundary, not a Shiprocket integration. It contains no carrier endpoint, credentials, live HTTP client, webhook handler, label download or shipment booking route. It does not alter orders or delivery status.
- Implementing a live Shiprocket adapter remains gated on confirming the current official API contract, supported idempotency behavior, authentication, shipment creation response, tracking and label flow, and webhook verification requirements. Until then, manual booking remains the only supported workflow.
