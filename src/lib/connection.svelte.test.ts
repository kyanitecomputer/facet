// SPDX-License-Identifier: Apache-2.0 OR MIT
// Copyright (c) The Kyanite Authors

// The path a real device uses: the HTTP client over a fake fetch, no mock.

import {
	create,
	type DescMessage,
	type MessageInitShape,
	toBinary,
	toJson,
} from "@bufbuild/protobuf";
import {
	GetCurrentUserResponseSchema,
	ListUsersResponseSchema,
	LoginResponseSchema,
	UserRole,
} from "@kyanite/schema/schema/v1/auth_pb";
import {
	ListInventoryResponseSchema,
	NodeKind,
} from "@kyanite/schema/schema/v1/node_pb";
import { GetSettingsResponseSchema } from "@kyanite/schema/schema/v1/settings_pb";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-svelte";

vi.mock("$app/env/public", () => ({
	PUBLIC_BOARD_TARGET: "cairn",
	PUBLIC_MOCK_SCENARIO: "",
	PUBLIC_NATS_WS_URL: "",
	PUBLIC_TOPOLOGY: "",
	PUBLIC_USE_MOCK: false,
	PUBLIC_OTEL_ENABLED: false,
}));
vi.mock("$app/state", () => ({
	page: { params: { id: "x" }, url: new URL("http://x/nodes/x") },
}));

import {
	isAuthenticated,
	isLogoutUnconfirmed,
	isSessionExpired,
} from "#lib/auth/auth.svelte.ts";
import {
	replacePassword,
	restoreSession,
	signIn,
	signOut,
} from "#lib/connection.ts";
import { getNodes, loadInventory } from "#lib/data/fabric.svelte.ts";
import {
	getSettings,
	getSettingsError,
	getUsers,
	loadSettings,
	loadUsers,
} from "#lib/data/settings.svelte.ts";
import { getSwitchDetail, loadSwitch } from "#lib/data/switch.svelte.ts";
import { createMockTransport, vega } from "#lib/mock/index.ts";
import { getTransport } from "#lib/nats.svelte.ts";
import NodePage from "../routes/nodes/[id]/+page.svelte";

type Reply = () => Response | Promise<Response>;

const CREDENTIALS = { username: "alice", password: "secret" };

let replies: Record<string, Reply>;
let calls: { method: string; url: string; init?: RequestInit }[];

function json(body: unknown, status = 200): Response {
	return new Response(JSON.stringify(body), {
		status,
		headers: { "content-type": "application/json" },
	});
}

function proto<T extends DescMessage>(
	schema: T,
	init: MessageInitShape<T>,
): Response {
	const body = toBinary(schema, create(schema, init)) as BodyInit;
	return new Response(body, {
		headers: { "content-type": "application/proto" },
	});
}

const unauthenticated = () => json({ code: "unauthenticated" }, 401);
const usersReply = () =>
	proto(ListUsersResponseSchema, {
		users: [{ username: "carol", role: UserRole.ADMIN }],
	});

/** Let `method` answer only once the returned function is called. */
function hold(method: string): (reply: Response) => void {
	const { promise, resolve } = Promise.withResolvers<Response>();
	replies[method] = () => promise;
	return resolve;
}

function called(method: string): number {
	return calls.filter((c) => c.method === method).length;
}

beforeEach(() => {
	const user = { username: "alice", role: UserRole.ADMIN, accessToken: "t" };
	replies = {
		Login: () =>
			json(toJson(LoginResponseSchema, create(LoginResponseSchema, user))),
		GetCurrentUser: () =>
			json(
				toJson(
					GetCurrentUserResponseSchema,
					create(GetCurrentUserResponseSchema, user),
				),
			),
		Logout: () => json({}),
		ListInventory: () =>
			proto(ListInventoryResponseSchema, {
				nodes: [{ id: "n1", name: "n1", kind: NodeKind.BMC }],
			}),
	};
	calls = [];
	vi.stubGlobal("fetch", (input: RequestInfo | URL, init?: RequestInit) => {
		const url = String(input instanceof Request ? input.url : input);
		const method = url.split("/").pop() ?? "";
		calls.push({ method, url, init });
		const aborted = new Promise<never>((_, reject) => {
			init?.signal?.addEventListener("abort", () =>
				reject(init.signal?.reason),
			);
		});
		const reply =
			replies[method] ?? (() => json({ code: "unimplemented" }, 501));
		return Promise.race([aborted, reply()]);
	});
});

afterEach(async () => {
	vi.useRealTimers();
	replies.Logout = () => json({});
	await signOut();
	vi.unstubAllGlobals();
});

describe("requests", () => {
	it("go to the Connect mount as binary protobuf with the cookie", async () => {
		await signIn(CREDENTIALS);
		await vi.waitFor(() => expect(getNodes()).toHaveLength(1));

		const call = calls.find((c) => c.method === "ListInventory");
		expect(call?.url).toMatch(
			/\/api\/connect\/schema\.v1\.InventoryService\/ListInventory$/,
		);
		expect(new Headers(call?.init?.headers).get("content-type")).toBe(
			"application/proto",
		);
		expect(call?.init?.credentials).toBe("include");
	});
});

describe("a change of the password", () => {
	const user = { username: "alice", role: UserRole.ADMIN, accessToken: "t" };
	const session = (mustChangePassword: boolean) => () =>
		json(
			toJson(
				LoginResponseSchema,
				create(LoginResponseSchema, { ...user, mustChangePassword }),
			),
		);

	beforeEach(async () => {
		replies.Login = session(true);
		replies.GetCurrentUser = session(true);
		await signIn(CREDENTIALS);
		expect(called("ListInventory")).toBe(0);
	});

	it("opens the backend", async () => {
		replies.ChangePassword = () => json({});
		expect(await replacePassword("a", "b")).toEqual({ ok: true });
		await vi.waitFor(() => expect(called("ListInventory")).toBe(1));
	});

	it.each([
		["got no answer", () => Promise.reject(new TypeError("Failed to fetch"))],
		[
			"the browser sent twice",
			() => json({ code: "permission_denied", message: "wrong" }, 403),
		],
	])("that %s is right if the device made it", async (_, reply) => {
		replies.ChangePassword = reply;
		const refused = await replacePassword("a", "b");
		expect(refused.ok).toBe(false);

		replies.GetCurrentUser = session(false);
		expect(await replacePassword("a", "b")).toEqual({ ok: true });
		expect(called("ChangePassword")).toBe(2);
	});
});

describe("a device that does not answer", () => {
	const silent: Reply = () => new Promise(() => {});

	async function settlesAfterTimeout(
		run: () => Promise<unknown>,
		seconds = 10,
	) {
		vi.useFakeTimers();
		let settled = false;
		const done = run().finally(() => {
			settled = true;
		});
		await vi.advanceTimersByTimeAsync(seconds * 1000 - 1000);
		expect(settled).toBe(false);
		await vi.advanceTimersByTimeAsync(2_000);
		expect(settled).toBe(true);
		return done;
	}

	it("fails the sign-in", async () => {
		await signOut();
		replies.Login = silent;
		expect(await settlesAfterTimeout(() => signIn(CREDENTIALS), 30)).toEqual({
			ok: false,
			error: "auth_unavailable",
		});
	});

	it("ends the session restore", async () => {
		await signOut();
		replies.GetCurrentUser = silent;
		expect(await settlesAfterTimeout(restoreSession)).toBe(false);
	});

	it("leaves the sign-out unconfirmed", async () => {
		await signIn(CREDENTIALS);
		replies.Logout = silent;
		await settlesAfterTimeout(signOut);
		expect(isAuthenticated()).toBe(false);
		expect(isLogoutUnconfirmed()).toBe(true);

		await signIn(CREDENTIALS);
		expect(isLogoutUnconfirmed()).toBe(false);
	});

	it("fails a data call", async () => {
		await signIn(CREDENTIALS);
		replies.ListUsers = silent;
		await settlesAfterTimeout(loadUsers);
		expect(getSettingsError()).not.toBeNull();
	});
});

describe("the end of a session", () => {
	it("drops the loaded data on sign-out", async () => {
		await signIn(CREDENTIALS);
		replies.ListUsers = usersReply;
		replies.GetSettings = () =>
			proto(GetSettingsResponseSchema, { settings: {} });
		await Promise.all([loadUsers(), loadSettings(), loadInventory()]);
		expect(getUsers()).toHaveLength(1);
		expect(getSettings()).not.toBeNull();

		// At once, not only when the device has answered.
		const release = hold("Logout");
		const out = signOut();
		expect(getTransport()).toBeNull();
		expect(getUsers()).toHaveLength(0);
		expect(getNodes()).toHaveLength(0);
		expect(getSettings()).toBeNull();
		release(json({}));
		await out;
		expect(isLogoutUnconfirmed()).toBe(false);
	});

	it("drops the loaded switch on sign-out", async () => {
		await signIn(CREDENTIALS);
		await loadSwitch("vega", createMockTransport(vega));
		expect(getSwitchDetail()).not.toBeNull();
		await signOut();
		expect(getSwitchDetail()).toBeNull();
	});

	it("counts a logout without a session as confirmed", async () => {
		await signIn(CREDENTIALS);
		replies.Logout = unauthenticated;
		await signOut();
		expect(isLogoutUnconfirmed()).toBe(false);
	});

	it("drops the loaded data when the session expires", async () => {
		await signIn(CREDENTIALS);
		replies.ListUsers = usersReply;
		await loadUsers();

		replies.GetSettings = unauthenticated;
		await loadSettings();
		expect(isSessionExpired()).toBe(true);
		expect(getTransport()).toBeNull();
		expect(getUsers()).toHaveLength(0);
		expect(getSettingsError()).toBeNull();
	});

	it("keeps a late reply out of the next session", async () => {
		await signIn(CREDENTIALS);
		const release = hold("ListUsers");
		const late = loadUsers();
		await vi.waitFor(() => expect(called("ListUsers")).toBe(1));
		await signOut();
		await signIn(CREDENTIALS);

		release(usersReply());
		await late;
		expect(getUsers()).toHaveLength(0);
	});

	it("does not end the next session with a late unauthenticated", async () => {
		await signIn(CREDENTIALS);
		const release = hold("ListUsers");
		const late = loadUsers();
		await vi.waitFor(() => expect(called("ListUsers")).toBe(1));
		await signOut();
		await signIn(CREDENTIALS);

		release(unauthenticated());
		await late;
		expect(isAuthenticated()).toBe(true);
		expect(getTransport()).not.toBeNull();
		expect(getSettingsError()).toBeNull();
	});

	it("does not end the next session with a slow logout", async () => {
		await signIn(CREDENTIALS);
		hold("Logout");
		const out = signOut();
		expect(isAuthenticated()).toBe(false);

		// The sign-in aborts the logout, whose reply would clear the new cookie.
		await signIn(CREDENTIALS);
		const logout = calls.find((c) => c.method === "Logout");
		expect(logout?.init?.signal?.aborted).toBe(true);
		await out;
		expect(isAuthenticated()).toBe(true);
		expect(isLogoutUnconfirmed()).toBe(false);
		expect(getTransport()).not.toBeNull();
	});
});

describe("node page", () => {
	it("asks once for the nodes when there are none", async () => {
		replies.ListInventory = () => proto(ListInventoryResponseSchema, {});
		await signIn(CREDENTIALS);
		await vi.waitFor(() => expect(called("ListInventory")).toBe(1));
		await loadInventory();
		calls = [];

		await render(NodePage);
		await new Promise((r) => setTimeout(r, 300));
		expect(called("ListInventory")).toBe(1);
	});
});
