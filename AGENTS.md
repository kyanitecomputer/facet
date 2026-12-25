# Agent guide — facet

Context for LLM agents working in this repository. Keep it accurate and generic;
put transient decisions and scratch notes in local (git-ignored) files, not here.

## What this is

Facet is the web UI for the Kyanite control plane (routers, switches, BMCs,
RMCs). It ships as a static, client-only SPA that can be served from an embedded
device, hosted on-prem, or wrapped in a Tauri v2 desktop shell.

## Stack

- **SvelteKit** (Svelte 5 runes) with `adapter-static` in SPA mode
  (`fallback: index.html`, `ssr = false`).
- **Tailwind CSS v4** with a small token layer; **anime.js** only in the dormant login scene.
- **Biome** for lint/format; **Vitest** (unit) and **Playwright** (e2e).
- **Paraglide (inlang)** for i18n (en/de/zh/ja).
- **ConnectRPC** (same origin, session cookie) for auth and, on an embedded
  single node such as a BMC, all request/reply data; **NATS** over WebSocket for
  request/reply on a fabric and for telemetry/serial streams where a node has it.
- **Protobuf** for all wire data, validated at runtime with **protovalidate**.
- Dependencies are minimal, pinned exact, and security-reviewed.

## Topology

Which adapter carries the data is decided by the build, never by the operator
(`src/lib/transport/select.ts`, `PUBLIC_TOPOLOGY`, default from
`PUBLIC_BOARD_TARGET`): a **fabric** (Vein, central host) uses NATS for
everything; an **embedded** build (Cairn on a BMC) is single-node: the device is
the only node, request/reply is ConnectRPC unary at `/api/connect`, and
telemetry/serial/KVM are offered only if the node advertises them in its
`NodeCapabilities` (so, without NATS, not at all). The nav and the dashboard
follow what the discovered nodes advertise (`src/lib/nav.ts`,
`src/lib/data/capabilities.ts`). A new request subject needs its Connect
mapping in `src/lib/transport/rpc.ts`.

## i18n

`messages/*.json`: every string is complete in en, de, zh and ja. en and de are
reviewed; **zh and ja are machine-translated** and welcome corrections. Add a
key to all four files in the same change.

## Look

The visual language is CrabEFI's "Ledger" (paper, ink, one action colour), with
neutrals cooled towards the Kyanite blue; `src/app.css` holds the tokens and the
rules. Use the tokens, `field` for inputs, `Table` for tables, `Notice` for state
messages and `SettingRow`/`SaveBar` for settings. `theme-contrast.svelte.test.ts`
checks the contrast of every text/surface pair: add new pairs there.
Name, logos and the accent colour come from `src/lib/brand/` (`#brand`, see
"Branding" in `README.md`): never write a product or vendor name in a component.

## Layout

- `src/lib/` — components, stores (`*.svelte.ts`), transport, i18n, theme.
- `src/routes/` — app shell and pages.
- `messages/` — Paraglide translation catalogues.
- `src-tauri/` — Tauri v2 desktop shell (Rust).
- `e2e/` — Playwright tests.

## Build & test

```sh
pnpm dev        # dev server
pnpm build      # static SPA -> ./build
pnpm check      # svelte-check
pnpm lint       # Biome
pnpm test       # unit + e2e
pnpm tauri dev  # desktop shell
```

## Schema

Generated TypeScript bindings come from the shared schema repo (`../schema`,
`src.kyanite.computer/schema`) and are consumed as the `@kyanite/schema` package.
Regenerate the schema there, then reinstall here. `schema-commit` names the
commit that CI, and Cairn when it embeds Facet, check out.

## Conventions

- Client-only: `load` and components run in the browser; branch on
  `runningInTauri()` for native APIs.
- All wire data is protobuf validated via protovalidate — no ad-hoc JSON schemas.
- Follow the org-wide [CONTRIBUTING guide](https://github.com/kyanitecomputer/.github/blob/main/CONTRIBUTING.md):
  Conventional Commits, DCO sign-off (`git commit -s`), SPDX headers, dual
  Apache-2.0 OR MIT licensing.

See `README.md`, `facet-architecture.md`, and `TECHNOLOGIES.md` for details.
