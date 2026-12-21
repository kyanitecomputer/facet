import { describe, expect, it } from "vitest";
import { planTransport, selectTopology } from "./select";

describe("selectTopology", () => {
	it("derives the topology from the board target", () => {
		expect(selectTopology({ explicit: "", boardTarget: "cairn" })).toBe(
			"embedded",
		);
		expect(selectTopology({ explicit: "", boardTarget: "vein" })).toBe(
			"fabric",
		);
		expect(selectTopology({ explicit: "", boardTarget: "" })).toBe("fabric");
	});

	it("lets a valid explicit value override the board target", () => {
		expect(selectTopology({ explicit: "fabric", boardTarget: "cairn" })).toBe(
			"fabric",
		);
		expect(selectTopology({ explicit: "embedded", boardTarget: "vein" })).toBe(
			"embedded",
		);
	});

	it("ignores an unknown explicit value", () => {
		expect(selectTopology({ explicit: "mesh", boardTarget: "cairn" })).toBe(
			"embedded",
		);
	});
});

describe("planTransport", () => {
	const natsUrl = "wss://bmc.local/nats";

	it("carries everything over NATS on a fabric", () => {
		expect(planTransport({ topology: "fabric", natsUrl, mock: false })).toEqual(
			{ requests: "nats", streams: "nats" },
		);
	});

	it("configures no backend on a fabric without a NATS URL", () => {
		expect(
			planTransport({ topology: "fabric", natsUrl: "", mock: false }),
		).toEqual({ requests: "none", streams: "none" });
	});

	it("uses Connect for requests and no streams on an embedded node without NATS", () => {
		expect(
			planTransport({ topology: "embedded", natsUrl: "", mock: false }),
		).toEqual({ requests: "connect", streams: "none" });
	});

	it("adds NATS for streams on an embedded node that has a server", () => {
		expect(
			planTransport({ topology: "embedded", natsUrl, mock: false }),
		).toEqual({ requests: "connect", streams: "nats" });
	});

	it("lets the mock stand in for either topology", () => {
		expect(
			planTransport({ topology: "fabric", natsUrl: "", mock: true }),
		).toEqual({ requests: "nats", streams: "nats" });
		expect(
			planTransport({ topology: "embedded", natsUrl, mock: true }),
		).toEqual({ requests: "connect", streams: "none" });
	});
});
