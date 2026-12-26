// SPDX-License-Identifier: Apache-2.0 OR MIT
// Copyright (c) The Kyanite Authors

import { Code, ConnectError } from "@connectrpc/connect";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { retryUnauthenticated } from "./retry";

const refused = new ConnectError("no session", Code.Unauthenticated);

describe("retryUnauthenticated", () => {
	beforeEach(() => void vi.useFakeTimers());
	afterEach(() => void vi.useRealTimers());

	/** The outcome of the call and how often it was made. */
	async function run(
		call: ReturnType<typeof vi.fn<() => Promise<string>>>,
		isCurrent = () => true,
	) {
		const result = retryUnauthenticated(call, isCurrent).catch((err) => err);
		await vi.runAllTimersAsync();
		return [await result, call.mock.calls.length];
	}

	it("makes a refused call once more", async () => {
		const call = vi.fn(async () => "ok").mockRejectedValueOnce(refused);
		expect(await run(call)).toEqual(["ok", 2]);
	});

	it("gives up after the second refusal", async () => {
		const call = vi.fn(async () => {
			throw refused;
		});
		expect(await run(call)).toEqual([refused, 2]);
	});

	it("does not repeat a call that may have been carried out", async () => {
		const lost = new ConnectError(
			"lost",
			Code.Unknown,
			undefined,
			undefined,
			new TypeError("Failed to fetch"),
		);
		const call = vi.fn(async () => {
			throw lost;
		});
		expect(await run(call)).toEqual([lost, 1]);
	});

	it("does not repeat a call for another session", async () => {
		const call = vi.fn(async () => {
			throw refused;
		});
		expect(await run(call, () => false)).toEqual([refused, 1]);
	});
});
