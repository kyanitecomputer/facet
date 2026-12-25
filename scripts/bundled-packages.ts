// SPDX-License-Identifier: Apache-2.0 OR MIT
// Copyright (c) The Kyanite Authors

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import type { Plugin } from "vite";
import { LICENSES_FILE, licenseTexts } from "./licenses.ts";

/** Where the list of bundled packages is written, relative to the project. */
export const BUNDLED_PACKAGES_FILE = ".svelte-kit/bundled-packages.json";

// pnpm lays packages out as node_modules/.pnpm/<name>@<version>[_peers]/node_modules/<name>/.
const PNPM_MODULE =
	/node_modules\/\.pnpm\/(?:[^/]+)\/node_modules\/((?:@[^/]+\/)?[^/]+)\/(.*)$/;
const STORE_ENTRY = /node_modules\/\.pnpm\/((?:@[^+/]+\+)?[^@/]+)@([^_/]+)/;

// Shipped, but not as modules of the package: Tailwind's base styles are inlined
// into the CSS and Paraglide generates its runtime into src/lib/paraglide.
const GENERATED_FROM = ["@inlang/paraglide-js", "tailwindcss"];

/** The packages of GENERATED_FROM at the version package.json pins. */
function generated(): string[] {
	const { devDependencies } = JSON.parse(
		readFileSync("package.json", "utf8"),
	) as { devDependencies: Record<string, string> };
	return GENERATED_FROM.map((name) => `${name}@${devDependencies[name]}`);
}

/**
 * Records the npm packages whose code ends up in the client bundle, as
 * name@version pairs. Everything is a devDependency because the SPA is
 * compiled, so the lockfile alone can't tell which packages ship; the SBOM
 * step uses this list to cut the lockfile SBOM down to the shipped set. Their license texts go into the build.
 */
export function bundledPackages(): Plugin {
	return {
		name: "facet:bundled-packages",
		apply: "build",
		generateBundle(_options, bundle) {
			if (this.environment.name !== "client") return;
			const found = new Set(generated());
			for (const output of Object.values(bundle)) {
				if (output.type !== "chunk") continue;
				for (const id of output.moduleIds) {
					const path = id.replaceAll("\\", "/");
					const entry = STORE_ENTRY.exec(path);
					if (!entry || !PNPM_MODULE.test(path)) continue;
					found.add(`${entry[1].replace("+", "/")}@${entry[2]}`);
				}
			}
			// The e2e run builds extra mock bundles; they must not replace the list
			// of the real build, so they redirect it.
			const file =
				process.env.FACET_BUNDLED_PACKAGES_FILE ?? BUNDLED_PACKAGES_FILE;
			const packages = [...found].sort();
			mkdirSync(dirname(file), { recursive: true });
			writeFileSync(file, `${JSON.stringify(packages, null, "\t")}\n`);
			this.emitFile({
				type: "asset",
				fileName: LICENSES_FILE,
				source: licenseTexts(packages),
			});
		},
	};
}
