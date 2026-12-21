import { UserRole } from "@kyanite/schema/schema/v1/auth_pb";
import { AddressMode } from "@kyanite/schema/schema/v1/settings_pb";
import { PowerState, ResetType } from "@kyanite/schema/schema/v1/system_pb";
import { describe, expect, it } from "vitest";
import {
	createMockConnectTransport,
	mj11Bmc,
	rackMixed,
} from "#lib/mock/index.ts";
import { ConnectTransport } from "#lib/transport/connect-transport.ts";
import { getNodes, loadInventory, startTelemetry } from "./fabric.svelte";
import { resetNode } from "./power";
import { fetchSerialTargets } from "./serial-targets";
import {
	createUser,
	deleteUser,
	getSettings,
	getUsers,
	loadSettings,
	loadUsers,
	setNetworkSettings,
} from "./settings.svelte";
import {
	clearSwitch,
	getSwitchDetail,
	loadSwitch,
	setPortAdmin,
} from "./switch.svelte";
import { fetchSystem } from "./system";

// The data layer is transport-agnostic; these run it over the Connect adapter
// against the mock served as a Connect backend, the way an embedded node runs.
function connectTo(scenario: typeof mj11Bmc) {
	return new ConnectTransport(createMockConnectTransport(scenario));
}

describe("data layer over the Connect adapter", () => {
	it("loads and validates the single-node inventory", async () => {
		await loadInventory(connectTo(mj11Bmc));

		expect(getNodes().map((n) => n.id)).toEqual(["mj11-bmc"]);
	});

	it("reads and writes management settings", async () => {
		const t = connectTo(mj11Bmc);
		await loadSettings(t);
		expect(getSettings()?.network?.hostname).toBe("mj11-bmc");

		await setNetworkSettings(
			{ mode: AddressMode.DHCP, hostname: "bmc-lab" },
			t,
		);
		expect(getSettings()?.network?.hostname).toBe("bmc-lab");
	});

	it("manages users", async () => {
		const t = connectTo(mj11Bmc);
		await loadUsers(t);
		expect(getUsers().map((u) => u.username)).toContain("admin");

		await createUser("lab", "correct horse battery", UserRole.READ_ONLY, t);
		expect(getUsers().find((u) => u.username === "lab")?.role).toBe(
			UserRole.READ_ONLY,
		);
		await deleteUser("lab", t);
		expect(getUsers().map((u) => u.username)).not.toContain("lab");
	});

	it("queries and changes the power state", async () => {
		const t = connectTo(mj11Bmc);

		expect((await fetchSystem("mj11-bmc", t))?.model).toBe("MJ11-EC1");
		expect((await fetchSystem("mj11-bmc", t))?.powerState).toBe(PowerState.ON);
		expect(await resetNode("mj11-bmc", ResetType.FORCE_OFF, t)).toBe(
			PowerState.OFF,
		);
		expect((await fetchSystem("mj11-bmc", t))?.powerState).toBe(PowerState.OFF);
	});

	it("reports no serial targets for a node without serial", async () => {
		expect(await fetchSerialTargets("mj11-bmc", connectTo(mj11Bmc))).toEqual(
			[],
		);
	});

	it("serves switch detail and its setters", async () => {
		const t = new ConnectTransport(createMockConnectTransport(rackMixed));
		await loadSwitch("spine-1", t);
		const port = getSwitchDetail()?.ports.find((p) => p.index === 6);
		expect(port?.adminUp).toBe(false);

		await setPortAdmin("spine-1", 6, true, t);
		expect(getSwitchDetail()?.ports.find((p) => p.index === 6)?.adminUp).toBe(
			true,
		);
		clearSwitch();
	});

	it("does not start telemetry on a transport without streams", () => {
		expect(startTelemetry("telemetry.>", connectTo(mj11Bmc))).toBeNull();
	});
});
