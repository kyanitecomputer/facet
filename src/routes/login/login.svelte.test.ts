// SPDX-License-Identifier: Apache-2.0 OR MIT
// Copyright (c) The Kyanite Authors

import { expect, test, vi } from "vitest";
import { render } from "vitest-browser-svelte";
import { registerAuthClient } from "#lib/auth/auth.svelte.ts";
import { createMockAuthClient } from "#lib/auth/mock-auth.ts";
import Page from "./+page.svelte";

// The build inlines these; Vitest has no value for them.
vi.mock("$app/env/public", () => ({
	PUBLIC_BOARD_TARGET: "vein",
	PUBLIC_MOCK_SCENARIO: "",
	PUBLIC_NATS_WS_URL: "",
	PUBLIC_TOPOLOGY: "",
	PUBLIC_USE_MOCK: false,
}));

test("offers a provider the backend lists, by name", async () => {
	registerAuthClient(createMockAuthClient([{ name: "Google", enabled: true }]));
	const screen = await render(Page);

	await expect
		.element(screen.getByRole("link", { name: "Continue with Google" }))
		.toHaveAttribute("href", "/api/auth/oidc/Google");
});

test("shows only the password form when the backend lists none", async () => {
	registerAuthClient(createMockAuthClient());
	const screen = await render(Page);

	await expect
		.element(screen.getByRole("button", { name: "Sign in" }))
		.toBeInTheDocument();
	expect(screen.getByRole("link").query()).toBeNull();
	expect(screen.getByText("or continue with").query()).toBeNull();
});

test("offers providers that share a name", async () => {
	const google = { name: "Google", enabled: true };
	registerAuthClient(createMockAuthClient([google, google]));
	const screen = await render(Page);

	await expect.element(screen.getByRole("link").nth(1)).toBeInTheDocument();
});

test("does not mention the mock login in a real build", async () => {
	const screen = await render(Page);

	await expect
		.element(screen.getByRole("button", { name: "Sign in" }))
		.toBeInTheDocument();
	expect(screen.getByText(/Mock backend/).query()).toBeNull();
});
