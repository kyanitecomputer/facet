// SPDX-License-Identifier: Apache-2.0 OR MIT
// Copyright (c) The Kyanite Authors

import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { loadEnv, type Plugin } from "vite";

/**
 * Resolves `#brand` to the module of the brand and product being built:
 * FACET_BRAND is a directory under src/lib/brand, or an absolute path to one
 * elsewhere, and PUBLIC_BOARD_TARGET the product in it.
 */
export function brandModule(): Plugin {
	return {
		name: "facet:brand",
		config(_config, { mode }) {
			const env = loadEnv(mode, process.cwd(), ["PUBLIC_", "FACET_"]);
			const module = resolve(
				"src/lib/brand",
				env.FACET_BRAND?.trim() || "kyanite",
				`${env.PUBLIC_BOARD_TARGET?.trim() || "vein"}.ts`,
			);
			if (!existsSync(module)) {
				throw new Error(
					`no brand module ${module} (FACET_BRAND, PUBLIC_BOARD_TARGET)`,
				);
			}
			return {
				resolve: { alias: { "#brand": module } },
				// Small logos stay files: a CSP need not allow `data:` images.
				build: { assetsInlineLimit: 0 },
			};
		},
	};
}
