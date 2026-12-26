// SPDX-License-Identifier: Apache-2.0 OR MIT
// Copyright (c) The Kyanite Authors

import { Code, ConnectError } from "@connectrpc/connect";
import { describe, expect, it, vi } from "vitest";
import { Draft } from "./draft.svelte.ts";

interface Network {
	hostname: string;
	ip: string;
}

/** A device whose saved value the test controls; saving is `submit`. */
function setup(
	submit?: (value: Network) => Promise<void>,
	reload = async () => {},
) {
	let saved = $state.raw<Network | undefined>({
		hostname: "bmc",
		ip: "10.0.0.1",
	});
	const device = {
		set: (value: Partial<Network>) => {
			saved = { hostname: "bmc", ip: "10.0.0.1", ...saved, ...value };
		},
	};
	const save = vi.fn(submit ?? (async (value: Network) => device.set(value)));
	const draft = new Draft(() => saved, reload, save);
	const { value } = draft;
	if (!value) throw new Error("not loaded");
	return { device, draft, save, value };
}

/** A promise the test settles by hand, for a save that is still running. */
function deferred() {
	let resolve = () => {};
	const promise = new Promise<void>((r) => {
		resolve = r;
	});
	return { promise, resolve };
}

describe("Draft", () => {
	it("has no value until the section is loaded", () => {
		const draft = new Draft<Network>(
			() => undefined,
			async () => {},
			async () => {},
		);
		expect(draft.value).toBeUndefined();
		expect(draft.changed).toEqual([]);
	});

	it("follows a saved value nobody edited", () => {
		const { device, draft, value } = setup();
		device.set({ ip: "10.0.0.2" });

		expect(value.ip).toBe("10.0.0.2");
		expect(draft.changed).toEqual([]);
	});

	it("keeps an edit and saves the other fields as they are now", async () => {
		const { device, draft, save, value } = setup();
		value.ip = "10.0.0.9";
		device.set({ hostname: "renamed-elsewhere" });

		expect(value.hostname).toBe("renamed-elsewhere");
		expect(draft.changed).toEqual(["ip"]);
		await draft.save();
		expect(save).toHaveBeenCalledWith({
			hostname: "renamed-elsewhere",
			ip: "10.0.0.9",
		});
		expect(draft.changed).toEqual([]);
	});

	it("forgets an edit that is typed back", () => {
		const { device, draft, value } = setup();
		value.hostname = "lab";
		value.hostname = "bmc";
		device.set({ hostname: "renamed-elsewhere" });

		expect(value.hostname).toBe("renamed-elsewhere");
		expect(draft.changed).toEqual([]);
	});

	it.each(["second", "bmc"])(
		"keeps %s typed while a save runs",
		async (typed) => {
			const call = deferred();
			const { device, draft, save, value } = setup(async (sent) => {
				await call.promise;
				device.set(sent);
			});
			value.hostname = "first";
			const saving = draft.save();
			expect(draft.saving).toBe(true);
			value.hostname = typed;
			await draft.save();
			call.resolve();
			await saving;

			expect(save).toHaveBeenCalledOnce();
			expect(draft.saving).toBe(false);
			expect(value.hostname).toBe(typed);
			expect(draft.changed).toEqual(["hostname"]);
		},
	);

	it("keeps the edits and says so when a save fails", async () => {
		const { draft, value } = setup(async () => {
			throw new Error("timeout");
		});
		value.hostname = "lab";
		await draft.save();

		expect(draft.problem).toBe("failed");
		expect(draft.saving).toBe(false);
		expect(draft.changed).toEqual(["hostname"]);

		draft.discard();
		expect(draft.problem).toBeUndefined();
		expect(value.hostname).toBe("bmc");
	});

	it("says that it is unclear when the device does not answer", async () => {
		const lost = new ConnectError("too late", Code.DeadlineExceeded);
		const { draft, save, value } = setup(async () => {
			throw lost;
		});
		value.hostname = "lab";
		await draft.save();

		expect(save).toHaveBeenCalledOnce();
		expect(draft.problem).toBe("unconfirmed");
		expect(draft.changed).toEqual(["hostname"]);
	});

	it("reads what the device has after a save without an answer", async () => {
		const loaded: string[] = [];
		const { device, draft, value } = setup(
			async () => {
				throw new ConnectError("too late", Code.DeadlineExceeded);
			},
			async () => {
				loaded.push("read");
				if (loaded.length === 2) device.set({ hostname: "lab" });
			},
		);
		value.hostname = "lab";
		await draft.save();

		expect(loaded).toHaveLength(2);
		expect(draft.changed).toEqual([]);
	});

	it("does not write if the current values cannot be read", async () => {
		const { draft, save, value } = setup(undefined, async () => {
			throw new Error("timeout");
		});
		value.hostname = "lab";
		await draft.save();

		expect(save).not.toHaveBeenCalled();
		expect(draft.problem).toBe("failed");
		expect(value.hostname).toBe("lab");
	});

	it.each(["bmc", "lab-2"])(
		"drops the failure once %s is typed",
		async (typed) => {
			const { draft, value } = setup(async () => {
				throw new Error("timeout");
			});
			value.hostname = "lab";
			await draft.save();
			value.hostname = typed;

			expect(draft.problem).toBeUndefined();
		},
	);
});
