# Facet — Technology Overview

Facet is the web UI for the Kyanite control plane: it manages the embedded
software stacks of routers, switches, BMCs and RMCs, from a single node up to a
full rack or datacenter. It ships as a **static, client-only SPA** that can be
served directly from an embedded device, hosted standalone on-prem, or embedded
in a Tauri v2 desktop shell.

The guiding constraints are **minimal dependencies** and **security first**.
Everything is bundled at build time, so there are no runtime dependencies and
all npm packages live under `devDependencies`.

## Stack at a glance

| Area | Technology | Version | Why |
| --- | --- | --- | --- |
| Framework | [SvelteKit](https://svelte.dev/docs/kit) | 3.5.0 | App framework, routing, build orchestration |
| | [Svelte 5](https://svelte.dev) (runes) | 5.60.2 | Reactive UI; compiler-based, tiny runtime |
| | [`@sveltejs/adapter-static`](https://svelte.dev/docs/kit/adapter-static) | 4.0.1 | SPA output (`fallback: index.html`), no server |
| Build | [Vite](https://vite.dev) | 8.4.1 | Dev server + bundler |
| Styling | [Tailwind CSS v4](https://tailwindcss.com) | 4.3.5 | Utility CSS via `@tailwindcss/vite`; hand-rolled shell |
| Animation | [anime.js v5](https://animejs.com) | 5.0.0 | Only in the dormant login scene |
| i18n | [Paraglide JS](https://paraglidejs.com/sveltekit) (inlang) | 3.5.0 | Compiler-based, tree-shakable i18n (en/de/zh/ja) |
| Backend comms | [`@nats-io/nats-core`](https://github.com/nats-io/nats.js) | 3.5.0 | NATS over WebSocket |
| Observability | [OpenTelemetry Browser SDK](https://github.com/open-telemetry/opentelemetry-browser) | 0.9.2 / 0.13.0 | Optional OTLP/HTTP browser tracing, only bundled when enabled |
| Wire format | [`@bufbuild/protobuf`](https://github.com/bufbuild/protobuf-es) | 2.17.0 | Single wire format for all backend data |
| Validation | [`@bufbuild/protovalidate`](https://github.com/bufbuild/protovalidate-es) | 1.3.0 | Runtime `buf.validate` checks on decoded payloads |
| Desktop | [Tauri v2](https://tauri.app) | 2.13 | Native shell wrapping the same SPA (`src-tauri/`) |
| Lint/format | [Biome](https://biomejs.dev) | 2.6.10 | Single tool for lint + format (incl. Svelte) |
| Unit tests | [Vitest](https://vitest.dev) | 5.1.2 | Node + browser (Playwright provider) projects |
| E2E tests | [Playwright](https://playwright.dev) | 1.65.2 | End-to-end browser tests |
| Types | [TypeScript](https://www.typescriptlang.org) | 6.0.3 | Strict type checking via `svelte-check` |

## How the pieces fit

### Rendering & deployment

The app runs as a pure client-side SPA. SSR and prerendering are disabled
(`src/routes/+layout.ts`), and `adapter-static` emits an `index.html` fallback so
client-side routing works whether the bundle is served from embedded firmware, a
static on-prem host, or the Tauri webview. There is no application server at
runtime.

### Internationalisation

Paraglide compiles `messages/*.json` into tree-shakable functions
(`src/lib/paraglide/`, generated, git-ignored). The locale strategy is
`["cookie", "preferredLanguage", "baseLocale"]` — deliberately **without** the
`url` strategy, which would 404 against a single-page fallback. Document `lang`
and `dir` are kept in sync client-side in the root layout for correct CJK/RTL
layout.

### Backend communication

`src/lib/nats.svelte.ts` is a reactive (Svelte 5 `$state`) NATS WebSocket
manager exposing the connection status and the session's transport. Both transports
sit behind a single typed port (`src/lib/transport/`) with a NATS adapter and a
ConnectRPC adapter (unary request/reply over same-origin HTTP, session-cookie
authenticated); the build's topology selects them (`select.ts`: a NATS fabric,
or an embedded single node such as a BMC). All backend
payloads are protobuf, decoded against the `@kyanite/schema` bindings and
validated with protovalidate before the UI trusts them. An in-process mock
transport (`src/lib/mock/`, enabled via `PUBLIC_USE_MOCK`) serves scenarios for
dev/test/CI without a live backend. Authentication is a single in-memory session
(Connect-based bearer token; see `src/lib/auth/`); WebAuthn/OIDC login flows are
still to come.

### Observability

`src/lib/telemetry/otel.ts` wires the OpenTelemetry Browser SDK to an OTLP/HTTP
exporter with document-load and fetch instrumentation. It is **opt-in** via
build-time env (`PUBLIC_OTEL_ENABLED`); `src/hooks.client.ts` imports it only
when the flag is set, so builds without it don't bundle the SDK. UI spans can
join the backend's OTLP traces — UI click → fetch → NATS → hardware.

### Validation

`src/lib/proto/validate.ts` validates untrusted data at the boundary with
protovalidate: decoded protobuf messages are checked against their `buf.validate`
constraints (a lazily-created, reused `Validator`) before the rest of the UI
consumes them. There are no ad-hoc JSON schemas — protobuf is the only contract.

### Configuration

Environment variables are declared and validated in `src/env.ts` using
SvelteKit's explicit environment variables (`defineEnvVars`), consumed type-safely via
`$app/env/public`, and inlined at build time. See `.env.example`.

## Dependency & supply-chain policy

- **Exact version pins.** `package.json` pins every dependency to an exact
  version (no `^`/`~` ranges); `pnpm-lock.yaml` pins the full transitive tree.
- **Release-age cooldown.** `pnpm-workspace.yaml` sets `minimumReleaseAge: 20160`
  (14 days) with `minimumReleaseAgeStrict: true` and
  `minimumReleaseAgeIgnoreMissingTime: false`. No newly published version —
  direct or transitive — is adopted until it has been on the registry for two
  weeks, by which time compromised releases are typically caught and pulled.
- **Checked lockfile.** `trustLockfile: false` applies the cooldown to the entries
  of the committed lockfile too, so CI's frozen install rejects a too-new version
  however it got there.
- **No build scripts.** No package may run install lifecycle scripts
  (`allowBuilds`); one that needs them has to be listed.
- **No code from a CDN.** The inlang plugin that reads `messages/` comes from the
  lockfile too, and a build without its messages fails.
- **No runtime dependencies.** The SPA ships only static, bundled assets, so all
  packages are `devDependencies`.
- **Security exceptions.** A fix younger than the cooldown may be adopted early
  through a `minimumReleaseAgeExclude` entry naming the advisory; the entry goes
  once the version is 14 days old.
- **Checks in CI.** `pnpm audit --audit-level high`, `pnpm dedupe --check`,
  fallow's dependency checks (unused, unlisted, unresolved) and OSV-Scanner on
  the lockfile (new advisories fail a PR; main is rescanned weekly into code
  scanning). Dependabot alerts and security updates are on.
- **SBOM.** `node scripts/sbom.ts <dir>` (run after `pnpm build`) writes SPDX 2.3
  SBOMs: `facet-lock.spdx.json` for every package the lockfile resolves and
  `facet-bundled.spdx.json` for those whose code ships in the SPA, taken from
  the module list the build records (`scripts/bundled-packages.ts`). Both name
  the fonts and the schema commit, and are the same for the same commit. CI uploads
  both as the `sbom` artifact; firmware images that embed facet carry the
  bundled one.

### Bumping a dependency

1. Edit the exact version in `package.json` (the target must be ≥ 14 days old, or
   the install fails).
2. Run `pnpm install` and review the `pnpm-lock.yaml` diff.
3. Run `pnpm lint && pnpm check && pnpm build && pnpm test`.
4. TypeScript stays on 6.x until a 7.1 release clears the cooldown (SvelteKit 3
   accepts 6 or ≥ 7.1).

## Licensing

Dual-licensed under [Apache-2.0](LICENSE-APACHE) **OR** [MIT](LICENSE-MIT).
