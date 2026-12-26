# Deploying

A build is a directory of static files. All settings are fixed at build time:
`.env.example` lists them, and `src/env.ts` checks them.

## Topology

`PUBLIC_TOPOLOGY` decides how the UI reaches its data. It follows from
`PUBLIC_BOARD_TARGET` if you don't set it.

| Topology | For | Data comes over |
|---|---|---|
| `embedded` | One device that serves its own UI, such as a BMC | ConnectRPC on the same address |
| `fabric` | A switch, or a central host that manages many devices | NATS over WebSocket |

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

## Desktop app

The `src-tauri/` crate wraps the same static SPA in a Tauri v2 webview. Tauri is
configured to consume the SvelteKit `build/` output (`frontendDist: ../build`)
and the Vite dev server on `http://localhost:5173`. Because the app runs in SPA
mode (no prerendering), `load` functions and components execute only in the
webview, where Tauri's native APIs are available. Use `runningInTauri()` from
`#lib/tauri.ts` to branch on the runtime. Building the desktop app requires a Rust
toolchain and the platform WebView dependencies.
