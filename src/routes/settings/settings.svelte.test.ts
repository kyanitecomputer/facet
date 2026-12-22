// SPDX-License-Identifier: Apache-2.0 OR MIT
// Copyright (c) The Kyanite Authors

import { create, toBinary } from "@bufbuild/protobuf";
import { Code, ConnectError } from "@connectrpc/connect";
import { UserRole } from "@kyanite/schema/schema/v1/auth_pb";
import {
	AddressMode,
	SetNetworkSettingsRequestSchema,
} from "@kyanite/schema/schema/v1/settings_pb";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { render } from "vitest-browser-svelte";
import { createMockTransport, vega } from "#lib/mock/index.ts";
import { useTransport } from "#lib/nats.svelte.ts";
import { requestSubjects } from "#lib/transport/subjects.ts";
import Page from "./+page.svelte";

vi.mock("$app/env/public", () => ({ PUBLIC_OTEL_ENABLED: false }));
vi.mock("$app/navigation", () => ({ beforeNavigate: vi.fn(), goto: vi.fn() }));

const device = createMockTransport(vega);

/** Set the device's network section without the page knowing. */
async function configure(hostname: string): Promise<void> {
	const network = { mode: AddressMode.DHCP, hostname, dnsServers: ["1.1.1.1"] };
	await device.request(
		requestSubjects.settingsSetNetwork,
		toBinary(
			SetNetworkSettingsRequestSchema,
			create(SetNetworkSettingsRequestSchema, { network }),
		),
	);
}

/** The page with an edited, unsaved DNS server. */
async function editDns() {
	const screen = await render(Page);
	const hostname = screen.getByLabelText("Hostname");
	await expect.element(hostname).toHaveValue("vega");
	const dns = screen.getByLabelText(/^DNS servers/);
	await dns.fill("9.9.9.9");
	const status = screen.getByRole("status").filter({ hasText: "DNS servers" });
	await expect.element(status).toHaveTextContent("Unsaved changes DNS servers");
	const save = screen
		.getByRole("button", { name: "Save" })
		.and(screen.getByRole("button", { disabled: false }));
	return { dns, hostname, save, status };
}

beforeEach(async () => {
	vi.restoreAllMocks();
	useTransport(device);
	await configure("vega");
});

test("a save keeps what was changed elsewhere since the page opened", async () => {
	const { dns, hostname, save, status } = await editDns();
	await configure("renamed-elsewhere");
	await save.click();

	await expect.element(status).not.toBeInTheDocument();
	// Both as the device returned them.
	await expect.element(hostname).toHaveValue("renamed-elsewhere");
	await expect.element(dns).toHaveValue("9.9.9.9");
});

test.each([requestSubjects.settingsGet, requestSubjects.settingsSetNetwork])(
	"says that saving failed and keeps the edit when %s fails",
	async (failing) => {
		const { dns, save, status } = await editDns();
		const request = device.request.bind(device);
		const calls = vi
			.spyOn(device, "request")
			.mockImplementation(async (subject, payload) => {
				if (subject === failing) throw new Error("timeout");
				return request(subject, payload);
			});
		await save.click();

		await expect
			.element(status)
			.toHaveTextContent(
				"Saving failed, the changes are still here. DNS servers",
			);
		await expect.element(dns).toHaveValue("9.9.9.9");
		// Nothing is written on top of a state the page could not read.
		expect(calls.mock.lastCall?.[0]).toBe(failing);
	},
);

describe("a failed change to the users", () => {
	/** The page on a device that refuses `subject`. */
	async function refuse(subject: string) {
		const request = device.request.bind(device);
		const calls = vi.spyOn(device, "request");
		calls.mockImplementation(async (called, payload) => {
			if (called === subject) {
				throw new ConnectError("not allowed", Code.InvalidArgument);
			}
			return request(called, payload);
		});
		const screen = await render(Page);
		const role = screen
			.getByRole("row", { name: /admin/ })
			.getByRole("combobox");
		await expect.element(role).toHaveValue(String(UserRole.ADMIN));
		const failed = () =>
			expect
				.element(screen.getByRole("alert"))
				.toHaveTextContent("The user change failed. not allowed");
		const listed = () =>
			calls.mock.calls.filter(([s]) => s === requestSubjects.usersList).length;
		return { screen, role, failed, listed };
	}

	test("keeps the form of a user that was not created", async () => {
		const { screen, failed } = await refuse(requestSubjects.usersCreate);
		const name = screen.getByRole("textbox", { name: "Username" });
		await name.fill("dave");
		await screen.getByLabelText("Password").fill("short");
		await screen.getByRole("button", { name: "Create" }).click();
		await failed();
		await expect.element(name).toHaveValue("dave");
	});

	test("puts a refused role back", async () => {
		const { role, failed } = await refuse(requestSubjects.usersSetRole);
		await role.selectOptions(String(UserRole.READ_ONLY));
		await failed();
		await expect.element(role).toHaveValue(String(UserRole.ADMIN));
	});

	test("shows a refused deletion", async () => {
		const { screen, role, failed, listed } = await refuse(
			requestSubjects.usersDelete,
		);
		const before = listed();
		await screen
			.getByRole("row", { name: /admin/ })
			.getByRole("button")
			.click();
		await failed();
		await expect.element(role).toBeVisible();
		// Someone else may have changed the list.
		expect(listed()).toBe(before + 1);
	});
});
