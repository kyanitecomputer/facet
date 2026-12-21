import { describe, expect, it, vi } from "vitest";
import type { TransportPort } from "./port";
import { SplitTransport } from "./split-transport";

function fakePort(kind: TransportPort["kind"], streams: boolean) {
	const unsubscribe = vi.fn();
	return {
		kind,
		streams,
		request: vi.fn(async () => new Uint8Array([1])),
		subscribe: vi.fn(() => ({ unsubscribe })),
		publish: vi.fn(),
		unsubscribe,
	};
}

describe("SplitTransport", () => {
	it("routes requests to the request port and streams to the stream port", async () => {
		const requests = fakePort("connect", false);
		const streams = fakePort("nats", true);
		const split = new SplitTransport(requests, streams);

		await split.request("inventory.list", new Uint8Array([9]), {
			timeoutMs: 1,
		});
		split.subscribe("telemetry.>", () => {});
		split.publish("serial.a.in", new Uint8Array([2]));

		expect(requests.request).toHaveBeenCalledWith(
			"inventory.list",
			new Uint8Array([9]),
			{ timeoutMs: 1 },
		);
		expect(streams.request).not.toHaveBeenCalled();
		expect(streams.subscribe).toHaveBeenCalledOnce();
		expect(streams.publish).toHaveBeenCalledOnce();
		expect(requests.subscribe).not.toHaveBeenCalled();
		expect(requests.publish).not.toHaveBeenCalled();
	});

	it("reports the request port's kind and the stream port's stream support", () => {
		const split = new SplitTransport(
			fakePort("connect", false),
			fakePort("nats", true),
		);
		expect(split.kind).toBe("connect");
		expect(split.streams).toBe(true);
	});
});
