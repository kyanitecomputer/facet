# Facet

The web UI for Kyanite devices: [Cairn](https://github.com/kyanitecomputer/cairn) on a server's management controller,
[Vein](https://github.com/kyanitecomputer/vein) on a switch, or a whole rack of them. It is a set of static files that a
device can serve itself. The same code also runs from a file server or as a desktop app.

> **Experimental.** It runs with made-up data today. No released firmware serves it yet.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshot-dark.png">
  <img src="docs/screenshot-light.png" alt="The page of a switch in Facet, with its temperature, power draw, addresses and a table of ports">
</picture>

## Try it

You need Node.js, [pnpm](https://pnpm.io), and
[schema](https://github.com/kyanitecomputer/schema) checked out next to this repository. The data comes from a mock in
the browser. Log in with `admin` / `admin`.

```sh
git clone https://github.com/kyanitecomputer/schema
git clone https://github.com/kyanitecomputer/facet
cd facet
pnpm install
PUBLIC_USE_MOCK=true pnpm dev
```

`PUBLIC_BOARD_TARGET=cairn` shows the UI of a single BMC instead of a rack.

## Develop

```sh
pnpm check      # types
pnpm lint       # Biome; pnpm lint:fix repairs what it can
pnpm test       # unit and end-to-end tests
pnpm build      # static files in build/
pnpm tauri dev  # the desktop app, needs Rust
```

It is written in Svelte 5 with SvelteKit and Tailwind CSS, and speaks Protobuf over
ConnectRPC or NATS. The text is in English, German, Chinese and Japanese (`messages/`). The
last two are machine-translated, so corrections are welcome.

## Documentation

- [Deploying](docs/deploying.md): settings, builds for a device, the desktop app
- [Branding](docs/branding.md): your own name, logo and colours
- [Architecture](facet-architecture.md) and what a [backend](facet-backend-contract.md) has to
  provide
- [Technologies](TECHNOLOGIES.md): what it is built with, and why

## Contributing

The [contributing guide](https://github.com/kyanitecomputer/.github/blob/main/CONTRIBUTING.md) applies to all Kyanite repositories.
Working with an LLM? [AGENTS.md](AGENTS.md) is written for it, and
[Using LLMs](https://github.com/kyanitecomputer/.github/blob/main/CONTRIBUTING.md#using-llms) has the
rules. Please report vulnerabilities [in private](https://github.com/kyanitecomputer/.github/blob/main/SECURITY.md).

## License

[Apache-2.0](LICENSE-APACHE) or [MIT](LICENSE-MIT), at your option.
