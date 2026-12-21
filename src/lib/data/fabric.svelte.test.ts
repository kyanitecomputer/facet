import { create, toBinary } from "@bufbuild/protobuf";
import { ListInventoryResponseSchema } from "@kyanite/schema/schema/v1/node_pb";
import { SensorReadingSchema } from "@kyanite/schema/schema/v1/sensor_pb";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createMockTransport, singleBmc, vega } from "#lib/mock/index.ts";
import type { TransportPort } from "#lib/transport/port.ts";
import {
	clearFabric,
	getInventoryError,
	getNodes,
	getSensor,
	loadInventory,
	startTelemetry,
} from "./fabric.svelte";

describe("fabric store", () => {
	afterEach(() => {
		clearFabric();
		vi.useRealTimers();
	});

	it("loads and validates inventory via the transport", async () => {
		await loadInventory(createMockTransport(singleBmc));

		expect(getNodes().map((n) => n.id)).toEqual(["bmc-1"]);
	});

	it("surfaces a node's advertised capabilities", async () => {
		await loadInventory(createMockTransport(vega));

		const caps = getNodes()[0]?.capabilities;
		// Vega is a passively-cooled switch: no KVM, serial + switch mgmt, and
		// monitoring limited to memory/storage/CPU-frequency (no temperature/fans).
		expect(caps?.kvm).toBe(false);
		expect(caps?.serialConsole).toBe(true);
		expect(caps?.switchManagement).toBe(true);
		expect(caps?.metrics.map((m) => m.id)).toEqual([
			"memory",
			"storage",
			"cpu_freq",
		]);
	});

	it("rejects an inventory that breaks the schema's rules", async () => {
		const reply = create(ListInventoryResponseSchema, { nodes: [{ id: "" }] });
		const port = {
			request: async () => toBinary(ListInventoryResponseSchema, reply),
		} as unknown as TransportPort;
		await loadInventory(port);

		expect(getInventoryError()).toContain("failed validation");
		expect(getNodes()).toHaveLength(0);
	});

	it("keeps the same sensor of two nodes apart", () => {
		let send: (payload: Uint8Array) => void = () => {};
		const port = {
			streams: true,
			subscribe(_subject: string, onMessage: typeof send) {
				send = onMessage;
				return { unsubscribe() {} };
			},
		} as unknown as TransportPort;
		startTelemetry("telemetry.>", port);
		for (const [nodeId, value] of [
			["a", 1],
			["b", 2],
		] as const) {
			const reading = create(SensorReadingSchema, {
				nodeId,
				sensorId: "cpu",
				value,
			});
			send(toBinary(SensorReadingSchema, reading));
		}

		expect(getSensor("a", "cpu")?.values).toEqual([1]);
		expect(getSensor("b", "cpu")?.values).toEqual([2]);
	});

	it("buffers telemetry readings per sensor", () => {
		vi.useFakeTimers();

		startTelemetry("telemetry.>", createMockTransport(singleBmc));
		vi.advanceTimersByTime(2500);

		expect(getSensor("bmc-1", "cpu")?.values.length).toBe(2);
	});
});
