# Beautify by Mansi V2 — Screen-by-screen product and UX specification

**Status:** Staging implementation baseline  
**Project:** Beautify by Mansi V2  
**Scope:** Mobile-first storefront, appointments, shop, academy, account, and support  
**Design direction:** Atelier Minimal — warm off-white, charcoal, blush, and rose gold

## 1. Product principles

The experience should feel calm, editorial, trustworthy, and easy to use on a phone. The interface must never imply that an appointment, order, payment, course enrolment, or account action succeeded unless the connected backend confirms it. Backend-dependent features must show explicit loading, empty, unavailable, error, and success states.

## 2. Design system

- Canvas: warm off-white; surfaces: white; accents: muted blush and rose gold; primary text: charcoal; action colour: deep muted berry.
- Use the existing Atelier tokens in `apps/web/src/app/atelier-tokens.css` as the canonical starting point.
- Use readable sans-serif body typography and restrained display typography. Use spacing, contrast, and hierarchy rather than heavy shadows.
- Cards may use 12–16px corner radii where appropriate; keep borders subtle and consistent.
- Motion must be restrained and respect `prefers-reduced-motion`.

## 3. Responsive and accessibility baseline

- Mobile-first design target: 390 × 844; support widths down to 320px without horizontal scrolling.
- Use approximately 16–20px mobile content gutters, a single-column flow on narrow screens, and progressively richer layouts at tablet (768px) and desktop (1024px) widths.
- Interactive targets must be at least 44 × 44px. Keep visible keyboard focus, semantic headings, programmatic labels, descriptive links, meaningful image alt text, and errors that are not communicated by colour alone.
- Target WCAG 2.2 AA. Test keyboard operation, focus order, reduced motion, contrast, and screen-reader announcements.

## 4. Global shell and navigation

Provide a consistent logo/wordmark, navigation, page container, button styles, breadcrumbs where useful, and shared feedback patterns. Desktop navigation may be horizontal. Mobile navigation must collapse behind a labelled, keyboard-operable menu control and expose its expanded state. The cart count must remain understandable to assistive technology.

## 5. Homepage

Required sections: compact navigation; hero statement; primary appointment enquiry and shop actions; studio offering highlights; service-catalogue link; and a clear footer. On mobile, stack sections vertically, keep the primary action prominent, and avoid decorative media that pushes core content below the fold. Include backend status only where relevant; do not advertise unconfigured availability.

## 6. Services catalogue

Load published bookable services from the existing public catalogue API. Each service may show its verified name, category, description, duration, price, and supported location types. Provide loading, empty, error/unavailable, and populated states. Never fabricate prices, durations, or available services. Link each published service to the appointment enquiry flow.

## 7. Service detail

When service-specific routes are introduced, show a verified description, inclusions, duration, price, preparation and aftercare information, related offerings, and an appointment action. Distinguish published content from planned content; omit unavailable fields rather than inventing them.

## 8. Appointment booking

Use a clear sequence: service selection; appointment location; date; live time availability; customer details; review; and server-confirmed result. Validate required fields and location eligibility. Do not invent time slots or show a confirmation before the backend returns a booking. While the catalogue or availability system is unconfigured, show a clear unavailable/contact fallback and keep public booking disabled.

## 9. Shop landing

Provide product categories, search/filter/sort when backed by real catalogue data, and a mobile two-column product grid where card content remains legible. Show a useful empty state when there are no products. Promotions must be date- and price-verified.

## 10. Product detail

Show product imagery, verified description, variants, sizing choices, quantity, care information, related items, and add-to-cart action. Support loading, unavailable, out-of-stock, invalid-variant, success, and error states. Do not claim virtual try-on unless it is functional.

## 11. Cart

Show line items, thumbnail, selected options, quantity, removal, subtotal, any verified shipping/tax, and total. Include empty-cart and recoverable error states. Preserve user changes and prevent accidental duplicate actions.

## 12. Checkout

Collect only required contact, delivery, and payment information. Show a clear order summary, inline validation, and a final review. Do not expose payment secrets or report payment success based only on a client-side response. Prevent duplicate order submissions.

## 13. Order confirmation and history

Show order reference, items, delivery details, and payment state only from verified server data. History and tracking must be authenticated and scoped to the correct customer.

## 14. Virtual nail showroom

Provide categories, style cards, product/service links, and clear mobile navigation. Describe the experience as an interactive 3D showroom only to the extent the shipped viewer works; otherwise label it as a preview or catalogue.

## 15. Academy landing

Show verified course formats, learning benefits, instructor information, testimonials, FAQs, and an enquiry action. Do not publish unconfirmed fees, dates, credentials, or seat availability.

## 16. Course detail

Show verified curriculum, outcomes, duration, format, instructor, and fees where configured. Clearly distinguish active enrolment from enquiry-only or planned courses.

## 17. Customer account

Support sign-in, registration, recovery, profile, appointments, orders, and settings only where secure backend flows exist. Protect session data, avoid exposing customer records, and provide clear session and recovery feedback.

## 18. Contact and support

Display only verified contact details, location, operating hours, and social links. Forms need labels, validation, success/error feedback, and a clear privacy boundary.

## 19. Per-screen acceptance checklist

For every screen, provide mobile and desktop layouts; reusable components; real interactions; loading/empty/error/success states; accessibility checks; backend dependencies; and testable acceptance criteria. Any incomplete integration must be reported explicitly.

## 20. Delivery order and safety boundaries

**P0:** responsive foundation, global navigation, homepage, published-services catalogue, and safe booking-unavailable state.  
**P1:** shop, product details, cart, checkout, and verified order confirmation.  
**P2:** virtual showroom, academy/course detail, contact/support, account flows, and full responsive/accessibility QA.

All implementation in this phase is restricted to the staging branch and staging preview. Do not change production, apply Supabase migrations, alter database records, seed services/resources/availability, enable public booking, or modify payment/authentication configuration without separate approval. Preserve existing API security controls, server-only service-role usage, rate limits, and fail-closed behaviour.
