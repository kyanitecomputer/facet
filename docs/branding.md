# Branding

A brand is one directory, `src/lib/brand/kyanite/` by default, holding all a
rebrand touches:

- `cairn.ts`, `vein.ts`: vendor and product name, logo (optionally another one
  for the dark scheme), favicon and login picture of each product, with the image
  files next to them (type `Brand` in `src/lib/brand/brand.ts`);
- `accent.css`: the action colour for the light and the dark scheme. Hover,
  selection and the login board follow from it; `src/app.css` holds the rest.

To add one, copy the directory, change it and build with its name, or with an
absolute path if it lives elsewhere:

```sh
FACET_BRAND=acme PUBLIC_BOARD_TARGET=cairn pnpm build
```

`PUBLIC_BOARD_TARGET` picks the product. Only the chosen brand's files end up in
the bundle. The contrast test covers every directory under `src/lib/brand/`;
`e2e/example-brand/` is a minimal brand the e2e tests build. The desktop shell has
its own name and icons in `src-tauri/`.
