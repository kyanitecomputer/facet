import { PowerState, ResetType } from "@kyanite/schema/schema/v1/system_pb";
import { describe, expect, it } from "vitest";
import { createMockTransport, rackMixed } from "#lib/mock/index.ts";
import { resetNode } from "./power";
import { fetchSystem } from "./system";

describe("fetchSystem", () => {
	it("reports the node's current power state", async () => {
		const t = createMockTransport(rackMixed);

		expect((await fetchSystem("bmc-7", t))?.powerState).toBe(PowerState.ON);
		await resetNode("bmc-7", ResetType.FORCE_OFF, t);
		expect((await fetchSystem("bmc-7", t))?.powerState).toBe(PowerState.OFF);
	});

	it("is null without a transport", async () => {
		expect(await fetchSystem("bmc-7", null)).toBeNull();
	});
});
