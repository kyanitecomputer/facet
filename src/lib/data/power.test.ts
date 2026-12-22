import { Code, ConnectError } from "@connectrpc/connect";
import { PowerState, ResetType } from "@kyanite/schema/schema/v1/system_pb";
import {
	NoRespondersError,
	RequestError,
	TimeoutError,
} from "@nats-io/nats-core";
import { describe, expect, it } from "vitest";
import { createMockTransport, rackMixed } from "#lib/mock/index.ts";
import { isUnanswered, resetNode } from "./power";

describe("resetNode", () => {
	it("maps reset actions to the resulting power state", async () => {
		const t = createMockTransport(rackMixed);

		expect(await resetNode("bmc-7", ResetType.FORCE_OFF, t)).toBe(
			PowerState.OFF,
		);
		expect(await resetNode("bmc-7", ResetType.ON, t)).toBe(PowerState.ON);
		// Push-button toggles from the current (on) state.
		expect(await resetNode("bmc-7", ResetType.PUSH_POWER_BUTTON, t)).toBe(
			PowerState.OFF,
		);
	});
});

describe("isUnanswered", () => {
	it.each([
		["a timeout", new ConnectError("", Code.DeadlineExceeded)],
		[
			"a broken connection",
			ConnectError.from(new TypeError("Failed to fetch")),
		],
		["a NATS timeout", new TimeoutError()],
		["a broken NATS connection", new RequestError("connection closed")],
	])("is true for %s", (_, err) => {
		expect(isUnanswered(err)).toBe(true);
	});

	it.each([
		["a refusal", new ConnectError("", Code.PermissionDenied)],
		["an unknown error of the device", new ConnectError("", Code.Unknown)],
		[
			"no NATS responder",
			new RequestError("", { cause: new NoRespondersError("power.reset") }),
		],
	])("is false for %s", (_, err) => {
		expect(isUnanswered(err)).toBe(false);
	});
});
