// SPDX-License-Identifier: Apache-2.0 OR MIT
// Copyright (c) The Kyanite Authors

import {
	ListInventoryRequestSchema,
	ListInventoryResponseSchema,
	NodeKind,
} from "@kyanite/schema/schema/v1/node_pb";
import { expect, test, vi } from "vitest";
import { render } from "vitest-browser-svelte";
import { createMockTransport } from "#lib/mock/index.ts";
import { route } from "#lib/mock/scenario.ts";
import { useTransport } from "#lib/nats.svelte.ts";
import { requestSubjects } from "#lib/transport/subjects.ts";
import { goto } from "$app/navigation";
import Page from "./+page.svelte";

// A Cairn build is embedded: the device is the only node.
vi.mock("$app/env/public", () => ({
	PUBLIC_BOARD_TARGET: "cairn",
	PUBLIC_MOCK_SCENARIO: "",
	PUBLIC_NATS_WS_URL: "",
	PUBLIC_TOPOLOGY: "",
	PUBLIC_USE_MOCK: false,
}));
vi.mock("$app/navigation", () => ({ goto: vi.fn() }));

test("says that the device could not be loaded", async () => {
	useTransport(createMockTransport({ name: "broken", nodes: [] }));
	const screen = await render(Page);

	await expect
		.element(screen.getByRole("heading", { name: "System" }))
		.toBeInTheDocument();
	await expect
		.element(screen.getByRole("alert"))
		.toHaveTextContent("This page's data could not be loaded.");
});

test("escapes the id of the device it leads to", async () => {
	const device = { id: "bmc#1", name: "bmc", kind: NodeKind.BMC };
	useTransport(
		createMockTransport({
			name: "one node",
			nodes: [],
			requests: {
				[requestSubjects.inventoryList]: route(
					ListInventoryRequestSchema,
					ListInventoryResponseSchema,
					() => ({ nodes: [device] }),
				),
			},
		}),
	);
	await render(Page);

	await vi.waitFor(() =>
		expect(goto).toHaveBeenCalledWith("/nodes/bmc%231", { replaceState: true }),
	);
});
