# Beautify by Mansi V2 — Three Visual Concepts

This concept board is a staging-only design artifact. Existing V2 routes, catalogue, cart, customer accounts, booking, staff workflows, API handlers, and Supabase schema are not changed by this design spec.

## Shared design principles

- Minimal, Linear-inspired information hierarchy: compact navigation, disciplined spacing, quiet separators, strong typography, and clear focus states.
- Palette: warm off-white #F8F7F4, paper #FFFEFC, charcoal #242326, muted text #777278, soft pink #F2DFE2, rose gold #B78C83.
- Use rose gold as a small accent, not a dominant surface.
- Product imagery and the live Three.js model remain the hero. Do not render an image in place of the model when the 3D viewer is supported.
- Keep keyboard controls, visible focus, reduced-motion behavior, accessible labels, mobile touch targets, and graceful WebGL fallback.
- 360-degree rotation should wrap continuously; preserve existing drag controls and camera zoom bounds.
- Virtual try-on must clearly distinguish a simulated preview from a fit guarantee. It may map product designs to a supported hand/overlay preview; do not claim camera try-on exists until permissions and tracking are implemented and tested.
- Responsive targets: 390px mobile, 834px tablet, and 1440px desktop.

## Concept A — Atelier Minimal (recommended foundation)

A warm off-white editorial storefront with charcoal navigation and one large product-stage region. The selected nail set is centered in the Three.js viewer. Product name, price, finish, shape, and a single primary action form a quiet adjacent column. A slim product rail sits below; customization appears in a compact inspector, not a stack of cards.

Interaction: drag to rotate, dedicated 360-degree auto-rotate toggle, bounded zoom controls, reset, and a virtual try-on entry point. On mobile, viewer first, product details second, sticky purchase action at the bottom. Soft pink is reserved for selected states; rose gold for fine rules and active controls.

## Concept B — Rose Atelier

A softer beauty-editorial direction with a pale blush canvas, warm white product surfaces, serif display headlines paired with restrained sans-serif UI text, and rose-gold details. The hero pairs a large 3D nail model with an editorial campaign image. Collection selection uses horizontal swatches and minimal labels; customization is presented as a small studio drawer.

Interaction: slow, restrained transitions and product-specific lighting, with the same accessible 360-degree rotation, zoom, reset, and try-on controls. On mobile the editorial image becomes a shallow header band and the 3D canvas remains the primary interactive focus.

## Concept C — Digital Gallery

A high-contrast charcoal gallery for a more technology-forward showroom. The main stage is charcoal with a subtle radial halo; nails are brightly lit and rose-gold is used for fine outlines and technical controls. Product information is compact, with a horizontal collection strip and a dedicated inspector panel.

Interaction: precision camera controls, explicit rotation angle state, zoom presets, and a split inspector/preview on wide screens. On mobile, the model remains full-width and inspector controls move below it. Maintain off-white text contrast and avoid excessive glow.

## Selection recommendation

Use Concept A as the V2 foundation. Borrow the editorial softness of Concept B for campaigns and the camera-control clarity of Concept C for the 3D inspector. This keeps the shopping experience calm and premium while making the 3D product model the primary differentiator.

## Implementation guardrails

1. Keep all work on `v2.0.0-foundation`.
2. No merge to `main`, no production deployment, no production environment edits, and no Supabase migration execution.
3. Preserve the existing cart, catalogue, account/gallery, booking, staff, and API contracts.
4. Keep Three.js lazy-loaded and use the current image fallback if WebGL is unavailable.
5. Validate the web app with typecheck, lint, build, and repository staging checks before considering a staging preview ready.
6. Virtual try-on scope is a clearly labelled preview experience until camera tracking and device-permission flows are implemented and verified.