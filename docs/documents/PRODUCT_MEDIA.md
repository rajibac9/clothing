# Product Media (Phase 23)

## Two coexisting paths, permanently (spec sections 15-19, 56-57)

`ProductImage`/`ProductVariantImage` (Phase 06/07) each gained an
OPTIONAL `file` FK alongside their existing `image_url`:

```http
POST /api/v1/products/{id}/images/            {"image_url": "https://..."}   (unchanged since Phase 06)
POST /api/v1/products/{id}/images/upload/      multipart: file, alt_text, sort_order   (Phase 23)
```

Both create the SAME `ProductImage` row shape; `resolved_url` (a model
property) and `ProductImageSerializer.to_representation` always render
whichever one is actually set, so a frontend never needs to know which
path produced a given image. Exactly one of `image_url`/`file` is set,
enforced by a `CheckConstraint` (`product_image_exactly_one_source`).
`ProductVariantImage` mirrors this exactly.

## Always PUBLIC (spec section 32)

Every product/variant image upload goes through `services.upload_file`
with `visibility=StorageVisibility.PUBLIC` — product media is
e-commerce-facing by nature, stored under `PUBLIC_MEDIA_ROOT`/served
under `PUBLIC_MEDIA_URL`, never the private document root.

## Ordering & primary image (spec sections 15-17) — unchanged logic

`sort_order` and the `is_primary` partial-unique-constraint pattern are
Phase 06/07's own, untouched. `ProductService.add_image_file`/
`ProductVariantService.add_image_file` call the SAME `set_primary_image`
the URL-based `add_image` already used — the first image (by either
path) still becomes primary automatically.

## Deletion & cleanup (spec section 17)

`remove_image` (both Product and Variant) checks
`apps.documents.services.is_file_referenced` before soft-deleting the
underlying `File` — a shared file (unlikely for product images
specifically, but checked generically, the same function every other
referrer uses) is never removed out from under something else still
pointing at it.

## Validation (spec sections 19-20)

Every upload goes through the SAME `validators.validate_upload` every
other file in this app does: real byte-signature sniffing (never trust
`Content-Type`/extension), Pillow-verified dimensions,
`MAX_PRODUCT_IMAGE_SIZE` (configurable,
`MAX_PRODUCT_IMAGE_SIZE_MB` env var). JPEG/PNG/WEBP/GIF — see
`constants.IMAGE_MIME_TYPES`.

## Thumbnails (spec sections 49-50)

`services.generate_thumbnail(file_obj)` — only for images, produces a
≤300×300 `File` row (`role=THUMBNAIL`, `parent_file=<original>`),
sharing the original's visibility. NOT called automatically on every
upload this phase (kept as an explicit, on-demand operation — a
future phase can wire it into the upload path directly once a real
frontend need for eager thumbnails is confirmed); available today via
`apps.documents.selectors.thumbnail_url_for`/`preview_payload` once one
has been generated.

## Variant images work for every retail category (spec section 18)

Nothing about `ProductVariantImage` — or its new `file` FK — assumes
clothing/color/size. A footwear variant (`Size 42`), an electronics
variant (`128GB / Black`), or a grocery variant (`500g pack`) all use
the identical model/upload path; `apps.products.models.variant` has
never encoded a fashion-specific concept anywhere (confirmed by
inspection before writing this phase).

## Alt text (spec section 57)

`alt_text` already existed on both models (Phase 06/07) — untouched,
accepted on both the URL and upload creation paths. This app never
auto-generates one.
