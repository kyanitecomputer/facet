// SPDX-License-Identifier: Apache-2.0 OR MIT
// Copyright (c) The Kyanite Authors

import { resolve } from "node:path";
import { resolveConfig } from "vite";
import { afterEach, expect, it, vi } from "vitest";
import { brandModule } from "../../../scripts/brand.ts";

afterEach(() => {
	vi.unstubAllEnvs();
});

/** The module `#brand` resolves to. */
async function brand(): Promise<string | undefined> {
	const config = await resolveConfig(
		{ configFile: false, plugins: [brandModule()] },
		"build",
	);
	return config.resolve.alias.find((a) => a.find === "#brand")?.replacement;
}

it("takes a brand from an absolute path", async () => {
	vi.stubEnv("FACET_BRAND", resolve("e2e/example-brand"));
	vi.stubEnv("PUBLIC_BOARD_TARGET", "cairn");
	expect(await brand()).toBe(resolve("e2e/example-brand/cairn.ts"));
});

it("refuses a product the brand does not have", async () => {
	vi.stubEnv("PUBLIC_BOARD_TARGET", "router");
	await expect(brand()).rejects.toThrow("no brand module");
});
