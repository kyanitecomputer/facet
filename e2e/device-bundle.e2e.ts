// SPDX-License-Identifier: Apache-2.0 OR MIT
// Copyright (c) The Kyanite Authors

import { readdirSync } from "node:fs";
import { expect, test } from "@playwright/test";

/** The scripts of a build, without the one in static/. */
function scripts(build: string): string[] {
	return readdirSync(`build-e2e/${build}/_app`, { recursive: true })
		.map(String)
		.filter((file) => file.endsWith(".js"));
}

test("a build for a device has one script", () => {
	expect(scripts("embedded")).toHaveLength(1);
	expect(scripts("fabric").length).toBeGreaterThan(1);
});

test("no page violates the policy of the build", async ({ page }) => {
	const violations: string[] = [];
	page.on("console", (message) => {
		if (message.text().includes("Content Security Policy")) {
			violations.push(`${page.url()}: ${message.text()}`);
		}
	});

	await page.goto("/login");
	await expect(
		page.locator("meta[http-equiv=content-security-policy]"),
	).toHaveAttribute("content", /^default-src 'none';/);
	await page.getByLabel("Username").fill("admin");
	await page.getByLabel("Password").fill("admin");
	await page.getByRole("button", { name: "Sign in" }).click();
	await expect(
		page.getByRole("heading", { name: "Device overview" }),
	).toBeVisible();

	for (const path of [
		"/",
		"/nodes",
		"/nodes/mj11-bmc",
		"/remote",
		"/monitoring",
		"/logs",
		"/settings",
	]) {
		await page.goto(path);
		await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
	}
	expect(violations).toEqual([]);
});

test("the settings lead to the licenses of what is bundled", async ({
	page,
	request,
}) => {
	await page.goto("/login");
	await page.getByLabel("Username").fill("admin");
	await page.getByLabel("Password").fill("admin");
	await page.getByRole("button", { name: "Sign in" }).click();
	await page.getByRole("link", { name: "Settings" }).click();
	await expect(
		page.getByRole("link", { name: "Show licenses" }),
	).toHaveAttribute("href", "/licenses.txt");

	const text = await (await request.get("/licenses.txt")).text();
	expect(text).toContain("@novnc/novnc 1.");
	expect(text).toContain("Mozilla Public License Version 2.0");
});
