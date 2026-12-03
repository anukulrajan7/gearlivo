# Brand marks

Brand marks were removed in Gearlivo's copy of this skill: the SVG registry (`kit/brands/`) and the app icons (`assets/app-icons.ts`) are third-party artwork and are not shipped. Trademarks stay with their owners.

- Gearlivo: use the Finder-G logo from `docs/brand/`, passed as `src` to `BrandMark` or an `<img>`.
- Any other product, payment method or bank: use a placeholder. `<BrandMark name="Acme" size={28} />` draws a plain rounded tile with the initial. Never draw a look-alike logo.

`BrandMark` takes `name`, optional `src`, `size`, `width` and `tile`. `brand` is only a free-text label.
