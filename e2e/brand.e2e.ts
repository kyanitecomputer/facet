// SPDX-License-Identifier: Apache-2.0 OR MIT
// Copyright (c) The Kyanite Authors

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "@playwright/test";

/** Images and text of a build, by path. */
function files(build: string): { path: string; text: string }[] {
	const dir = join("build-e2e", build);
	return readdirSync(dir, { recursive: true, withFileTypes: true })
		.filter((f) => f.isFile() && !/\.(br|gz)$/.test(f.name))
		.map((f) => {
			const path = join(f.parentPath, f.name);
			return { path, text: readFileSync(path, "latin1") };
		});
}

function images(build: string): string[] {
	return files(build)
		.map((f) => /([\w-]+)\.[\w-]+\.(?:png|svg)$/.exec(f.path)?.[1])
		.filter((name) => name !== undefined)
		.sort();
}

test("another brand replaces the name, images and accent", async ({ page }) => {
	await page.emulateMedia({ colorScheme: "light" });
	await page.goto("/login");

	await expect(page).toHaveTitle("Outpost · Sign in");
	await expect(
		page.getByText("Sign in to the Example control plane."),
	).toBeVisible();
	await expect(page.getByRole("button", { name: "Sign in" })).toHaveCSS(
		"background-color",
		"rgb(122, 42, 107)",
	);
	await expect(page.locator("link[rel=icon]")).toHaveAttribute(
		"href",
		/\/logo\.[^/]+\.svg$/,
	);

	await expect(page.locator(".login-art img")).toHaveAttribute(
		"src",
		/\/login\.[^/]+\.svg$/,
	);

	const logo = page.locator("form").locator("xpath=..").locator("img");
	await expect(logo).toHaveAttribute("src", /\/logo\.[^/]+\.svg$/);
	await page.emulateMedia({ colorScheme: "dark" });
	await expect(logo).toHaveAttribute("src", /\/logo-dark\.[^/]+\.svg$/);
});

test("a build holds only its own brand", () => {
	expect(images("brand")).toEqual(["login", "logo", "logo-dark"]);
	expect(images("embedded")).toEqual(["favicon-cairn", "logo-cairn"]);
	expect(images("fabric")).toEqual(["favicon-vein", "logo-vein"]);

	const accents = files("brand").filter((f) =>
		f.text.includes("--brand-dark:"),
	);
	expect(accents).toHaveLength(1);
	expect(accents[0].text).not.toContain("#1351a6");
});
