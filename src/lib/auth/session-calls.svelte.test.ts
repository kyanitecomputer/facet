// SPDX-License-Identifier: Apache-2.0 OR MIT
// Copyright (c) The Kyanite Authors

import {
	Code,
	ConnectError,
	createClient,
	createRouterTransport,
	type ServiceImpl,
} from "@connectrpc/connect";
import { AuthService } from "@kyanite/schema/schema/v1/auth_pb";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
	changePassword,
	getSession,
	login,
	logout,
	registerAuthClient,
	renew,
	restore,
} from "./auth.svelte";
import { keepAlive, RENEW_INTERVAL_MS } from "./keep-alive";

/** A device where somebody else set the password, unless `impl` differs. */
function device(impl: Partial<ServiceImpl<typeof AuthService>>): void {
	registerAuthClient(
		createClient(
			AuthService,
			createRouterTransport((router) =>
				router.service(AuthService, {
					login: () => ({ username: "ops", mustChangePassword: true }),
					logout: () => ({}),
					...impl,
				}),
			),
		),
	);
}

function refuse(code: Code): () => never {
	return () => {
		throw new ConnectError("because", code);
	};
}

const credentials = { username: "ops", password: "secret" };

beforeEach(() => void vi.useFakeTimers());
afterEach(async () => {
	vi.useRealTimers();
	await logout();
});

/** Settle a call that may wait before it asks again. */
async function settle<T>(call: Promise<T>): Promise<T> {
	await vi.runAllTimersAsync();
	return call;
}

describe("login", () => {
	it("is never repeated", async () => {
		const call = vi.fn(refuse(Code.Unauthenticated));
		device({ login: call });
		expect(await settle(login(credentials))).toEqual({
			ok: false,
			error: "invalid_credentials",
		});
		expect(call).toHaveBeenCalledOnce();
	});

	it("tells too many failures from a broken service", async () => {
		device({ login: refuse(Code.ResourceExhausted) });
		expect(await login(credentials)).toMatchObject({ error: "throttled" });
		device({ login: refuse(Code.Unavailable) });
		expect(await login(credentials)).toMatchObject({
			error: "auth_unavailable",
		});
	});
});

describe("restore and renew", () => {
	it("ask once more after a refusal", async () => {
		const reply = () => ({ username: "ops", mustChangePassword: false });
		const call = vi
			.fn(reply)
			.mockImplementationOnce(refuse(Code.Unauthenticated));
		device({ getCurrentUser: call });
		expect(await settle(restore())).toBe(true);
		expect(call).toHaveBeenCalledTimes(2);

		call.mockImplementationOnce(refuse(Code.Unauthenticated));
		expect(await settle(renew())).toBe("same");
		expect(call).toHaveBeenCalledTimes(4);
	});

	it("take over that the password must be changed", async () => {
		let mustChangePassword = false;
		device({ getCurrentUser: () => ({ username: "ops", mustChangePassword }) });
		await restore();
		expect(getSession()?.mustChangePassword).toBe(false);
		mustChangePassword = true;
		expect(await renew()).toBe("changed");
		expect(getSession()?.mustChangePassword).toBe(true);
	});

	it("drop an answer that a change of the password overtook", async () => {
		const answer = Promise.withResolvers<void>();
		device({
			changePassword: () => ({}),
			getCurrentUser: async () => {
				await answer.promise;
				return { username: "ops", mustChangePassword: true };
			},
		});
		await login(credentials);
		const renewal = renew();
		await changePassword("secret", "a longer secret");
		answer.resolve();
		expect(await settle(renewal)).toBe("same");
		expect(getSession()?.mustChangePassword).toBe(false);
	});

	it("tell the end of the session from a device out of reach", async () => {
		device({ getCurrentUser: refuse(Code.Unavailable) });
		await login(credentials);
		expect(await settle(renew())).toBe("same");
		device({ getCurrentUser: refuse(Code.Unauthenticated) });
		expect(await settle(renew())).toBe("over");
	});
});

describe("changePassword", () => {
	it("leaves the session and what else it says", async () => {
		device({ changePassword: () => ({}) });
		await login(credentials);
		expect(getSession()?.mustChangePassword).toBe(true);
		expect(await changePassword("secret", "a longer secret")).toEqual({
			ok: true,
		});
		expect(getSession()).toMatchObject({
			username: "ops",
			mustChangePassword: false,
		});
	});

	it.each([
		[Code.PermissionDenied, { error: "wrong_current" }],
		[Code.InvalidArgument, { error: "rejected", reason: "because" }],
		[Code.ResourceExhausted, { error: "throttled" }],
		[Code.DeadlineExceeded, { error: "unconfirmed" }],
		[Code.Aborted, { error: "failed" }],
	])("maps code %i", async (code, want) => {
		const call = vi.fn(refuse(code));
		device({ changePassword: call });
		await login(credentials);
		expect(await settle(changePassword("a", "b"))).toEqual({
			ok: false,
			...want,
		});
		expect(call).toHaveBeenCalledOnce();
		expect(getSession()?.mustChangePassword).toBe(true);
	});
});

describe("keepAlive", () => {
	const events = new EventTarget();
	beforeEach(() => {
		vi.stubGlobal("addEventListener", events.addEventListener.bind(events));
		vi.stubGlobal(
			"removeEventListener",
			events.removeEventListener.bind(events),
		);
	});
	afterEach(() => void vi.unstubAllGlobals());

	it("renews at most once a minute, and only when something is done", () => {
		const call = vi.fn(async () => {});
		const stop = keepAlive(call);
		const act = (type: string) => events.dispatchEvent(new Event(type));

		act("keydown");
		expect(call).not.toHaveBeenCalled();
		vi.advanceTimersByTime(10 * RENEW_INTERVAL_MS);
		expect(call).not.toHaveBeenCalled();
		act("keydown");
		act("pointerdown");
		expect(call).toHaveBeenCalledOnce();
		vi.advanceTimersByTime(RENEW_INTERVAL_MS);
		act("popstate");
		expect(call).toHaveBeenCalledTimes(2);

		stop();
		vi.advanceTimersByTime(RENEW_INTERVAL_MS);
		act("wheel");
		expect(call).toHaveBeenCalledTimes(2);
	});
});
