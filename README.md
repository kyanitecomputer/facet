# Facet

Facet is the web UI for the Kyanite control plane. It manages the embedded
software stacks of routers, switches, BMCs and RMCs — from a single node up to a
full rack or datacenter.

> **Status:** experimental — expect breaking changes.

The UI ships as a pure client-side SPA that can be:

- **bundled and served directly** from the embedded system, or
- **hosted standalone** on-prem behind a static file server, or
- **embedded into a Tauri v2** desktop shell (`src-tauri/`).

## Stack

- **SvelteKit** (Svelte 5, runes) with `adapter-static` in SPA mode
  (`fallback: index.html`, SSR/prerender disabled).
- **Tailwind CSS v4** for a hand-rolled, dependency-light UI.
- **Paraglide (inlang)** for i18n — `en`, `de`, `zh`, `ja`.
- **NATS** (`@nats-io/nats-core`) for backend
  communication over WebSocket.
- **OpenTelemetry** browser tracing (OTLP/HTTP), opt-in and tree-shaken when
  disabled, so UI spans join the backend's OTLP traces end to end.
- **Biome** for linting and formatting; **Vitest** and **Playwright** for tests.

Dependencies are kept to a minimum with a focus on security.

## Scripts

```sh
pnpm dev          # start the dev server
pnpm build        # build the static SPA into ./build
pnpm preview      # preview the production build
pnpm check        # type-check with svelte-check
pnpm lint         # lint + format check (Biome)
pnpm format       # apply Biome formatting
pnpm lint:fix     # apply Biome lint + format fixes
pnpm test:unit    # Vitest (server + browser projects)
pnpm test:e2e     # Playwright end-to-end tests
pnpm test         # unit + e2e
pnpm tauri dev    # run the desktop shell (builds the SPA + Rust app)
pnpm tauri build  # produce a desktop bundle
```

## Desktop (Tauri v2)

The `src-tauri/` crate wraps the same static SPA in a Tauri v2 webview. Tauri is
configured to consume the SvelteKit `build/` output (`frontendDist: ../build`)
and the Vite dev server on `http://localhost:5173`. Because the app runs in SPA
mode (no prerendering), `load` functions and components execute only in the
webview, where Tauri's native APIs are available. Use `runningInTauri()` from
`#lib/tauri.ts` to branch on the runtime. Building the desktop app requires a Rust
toolchain and the platform WebView dependencies.

## Configuration

All environment variables are declared and validated in `src/env.ts` and
consumed type-safely via `$app/env/public`. Because the bundle is static, values
are inlined at build time — see `.env.example` for the full list (OTLP endpoint,
telemetry toggle, NATS WebSocket URL, topology).

## Builds for a device

A build with the embedded topology (`PUBLIC_BOARD_TARGET=cairn`) is served by the
device it manages. It differs from the others in two ways
(`scripts/device-build.ts`):

- All of the script is one file. A BMC spends more on the TLS handshake of a
  connection than on the bytes, and browsers open many connections for many files.
- `index.html` has a Content-Security-Policy. The server should send the same as a
  header, with `frame-ancestors 'none'` added, which a page cannot set for itself.

Any build is reproducible: the version is the commit, not the time. It has the
license texts of the packages in it in `licenses.txt`. A bundled package with a
license that is not listed in `scripts/licenses.ts` fails the build.

## Branding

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

## Project layout

```
src/
  app.css              Tailwind v4 theme + base styles
  app.html             SPA document shell
  env.ts               Typed, build-time public env vars
  hooks.client.ts      Client error handling + telemetry bootstrap
  hooks.ts             Locale-aware URL rerouting (Paraglide)
  lib/
    brand/             Product names, logos and accent colours, per brand
    nats.svelte.ts     Reactive NATS connection manager
    connection.ts      Env-driven transport/auth wiring (real vs. mock)
    transport/         Typed transport port, NATS + ConnectRPC adapters, topology selection
    proto/             protovalidate validator for decoded payloads
    auth/              In-memory session state + mock authenticator
    data/              Reactive domain state (fabric, switch, settings, …)
    mock/              In-process mock backend + scenarios
    telemetry/otel.ts  Optional OpenTelemetry browser tracing
    theme.svelte.ts    Light/dark theme store
    i18n.svelte.ts     Reactive locale switching
    nav.ts             App-shell navigation model
    tauri.ts           Tauri runtime detection seam
    components/        Hand-rolled shell + UI components
  routes/              App shell + pages (overview, nodes, remote,
                       monitoring, logs, settings, login)
messages/              Paraglide translation catalogues
e2e/                   Playwright tests
src-tauri/             Tauri v2 desktop shell (Rust)
```

> Backend data flows over NATS or ConnectRPC (by topology) as protobuf (`@kyanite/schema`),
> validated with protovalidate; an in-process mock backend (`PUBLIC_USE_MOCK`)
> exercises the same wiring without a live backend. Authentication is a single
> in-memory session today (mock `admin`/`admin`); WebAuthn/OIDC login flows and
> the real backend responders arrive in later steps.

## Contributing

See the org-wide [CONTRIBUTING guide](https://github.com/kyanitecomputer/.github/blob/main/CONTRIBUTING.md).
Contributions are dual-licensed.

## Security

See the org-wide [SECURITY policy](https://github.com/kyanitecomputer/.github/blob/main/SECURITY.md).

## License

Licensed under either of [Apache License, Version 2.0](LICENSE-APACHE) or
[MIT license](LICENSE-MIT) at your option.
