// SPDX-License-Identifier: Apache-2.0 OR MIT
// Copyright (c) The Kyanite Authors

import { expect, test, vi } from "vitest";
import { render } from "vitest-browser-svelte";
import { createMockTransport, mj11Bmc } from "#lib/mock/index.ts";
import { useTransport } from "#lib/nats.svelte.ts";
import { createHttpTransport } from "#lib/transport/connect.ts";
import { ConnectTransport } from "#lib/transport/connect-transport.ts";
import { requestSubjects } from "#lib/transport/subjects.ts";
import Page from "./+page.svelte";

vi.mock("$app/env/public", () => ({
	PUBLIC_BOARD_TARGET: "cairn",
	PUBLIC_MOCK_SCENARIO: "",
	PUBLIC_NATS_WS_URL: "",
	PUBLIC_TOPOLOGY: "",
	PUBLIC_USE_MOCK: false,
}));
vi.mock("$app/state", () => ({ page: { params: { id: "mj11-bmc" } } }));

test("says that a power action failed", async () => {
	const { [requestSubjects.powerReset]: _, ...requests } =
		mj11Bmc.requests ?? {};
	useTransport(createMockTransport({ ...mj11Bmc, requests }));
	const screen = await render(Page);
	await screen.getByRole("button", { name: "Force off" }).click();
	await screen.getByRole("button", { name: "Confirm" }).click();

	await expect
		.element(screen.getByRole("alert"))
		.toHaveTextContent("The power action failed.");
	await expect.element(screen.getByText("On", { exact: true })).toBeVisible();
});

test("does not call a power action failed when the connection breaks", async () => {
	const device = createMockTransport(mj11Bmc);
	const request = device.request.bind(device);
	const http = new ConnectTransport(createHttpTransport("/api/connect"));
	vi.spyOn(device, "request").mockImplementation((subject, payload) =>
		subject === requestSubjects.powerReset
			? http.request(subject, payload)
			: request(subject, payload),
	);
	useTransport(device);
	const screen = await render(Page);
	vi.stubGlobal("fetch", async () => {
		throw new TypeError("Failed to fetch");
	});
	await screen.getByRole("button", { name: "Force off" }).click();
	await screen.getByRole("button", { name: "Confirm" }).click();

	await expect
		.element(screen.getByRole("alert"))
		.toHaveTextContent(
			"The device did not answer, so the power action may still happen.",
		);
	vi.unstubAllGlobals();
});
