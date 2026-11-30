# Beautify by Mansi — 3D Asset Capture Guide

Use this checklist before creating a product-specific 3D model. The goal is to reproduce the physical press-on set accurately, not to invent missing design details.

## 1. Photograph the real set

For each catalogue design, capture:

- One straight-on photo of all five nails arranged in order.
- One close-up of the thumb and little-finger nails.
- One angled photo showing the nail curvature and thickness.
- One side-profile photo showing the apex and free-edge shape.
- One photo of the underside if the inner curve or fit profile is important.

## 2. Capture conditions

- Use a plain, matte, neutral background.
- Use soft, even daylight or diffused lighting; avoid coloured lights and strong reflections.
- Keep the camera parallel to the nail surface for the straight-on reference.
- Keep the full nail set in frame and avoid filters, portrait blur, or beauty effects.
- Include a ruler or scale reference in one frame, without covering the nails.

## 3. Record product specifications

Record these for each design:

| Field | What to record |
| --- | --- |
| Product ID | Exact catalogue ID, e.g. `rose-french` |
| Shape | Almond, coffin, square, oval, stiletto, etc. |
| Length | Short, medium, long, or measured length |
| Sizes | Width and length for each offered nail size |
| Finish | Gloss, matte, chrome, pearl, cat-eye, etc. |
| Colours | Base colour and each accent colour |
| Art placement | Which nail has each pattern, gem, line, or charm |
| Thickness | Approximate side-profile thickness |
| Notes | Any asymmetry or handmade detail that must be retained |

## 4. 3D model delivery

- Preferred format: GLB (glTF 2.0 binary).
- Use one model per catalogue product ID, e.g. `rose-french.glb`.
- Keep textures embedded and optimize the file for mobile loading.
- Center the model and apply transforms before export.
- Use physically based materials where practical.
- Do not include copyrighted artwork or assets without permission.

## 5. Approval gate

Before setting `model3d` in `src/features/catalogue/products.ts`:

1. Compare the model against the real product photos.
2. Verify shape, length, colour, finish, and decoration placement.
3. Check the model on a mobile device.
4. Get approval from the product owner.
5. Only then publish the model as the product's 3D representation.

Until approval, leave `model3d` unset. The existing viewer will continue to show its clearly labelled illustrative preview.
