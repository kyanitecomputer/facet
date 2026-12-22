import { create, type MessageInitShape } from "@bufbuild/protobuf";
import {
	type NodeCapabilitiesSchema,
	NodeKind,
	type NodeSummary,
	NodeSummarySchema,
} from "@kyanite/schema/schema/v1/node_pb";
import { SensorType } from "@kyanite/schema/schema/v1/sensor_pb";
import { describe, expect, it } from "vitest";
import { navItems, nodeHref, visibleNavItems } from "./nav";

describe("navItems", () => {
	it("exposes the control-plane routes in order", () => {
		expect(navItems.map((item) => item.href)).toEqual([
			"/",
			"/nodes",
			"/remote",
			"/monitoring",
			"/logs",
			"/settings",
		]);
	});

	it("gives every item an icon and a label", () => {
		for (const item of navItems) {
			expect(item.icon.length).toBeGreaterThan(0);
			expect(item.label()).not.toBe("");
		}
	});
});

describe("nodeHref", () => {
	it.each(["bmc-7", "bmc#1", "bmc/1", "50%", "bmc 1", "机架?"])(
		"makes one path segment of %s, as the address bar shows it",
		(id) => {
			const { pathname, search, hash } = new URL(nodeHref(id), "http://bmc");
			expect(pathname).toBe(nodeHref(id));
			expect(decodeURIComponent(pathname.slice("/nodes/".length))).toBe(id);
			expect(search + hash).toBe("");
		},
	);
});

describe("visibleNavItems", () => {
	const caps = (c: MessageInitShape<typeof NodeCapabilitiesSchema>) =>
		create(NodeSummarySchema, {
			id: "n",
			name: "n",
			kind: NodeKind.BMC,
			capabilities: c,
		});
	const hrefs = (nodes: NodeSummary[], topology: "embedded" | "fabric") =>
		visibleNavItems(nodes, topology).map((i) => i.href);

	it("shows only the unconditional items before the inventory arrives", () => {
		expect(hrefs([], "embedded")).toEqual(["/", "/nodes", "/settings"]);
	});

	it("hides remote and monitoring on a node that offers neither", () => {
		expect(hrefs([caps({ powerControl: true })], "embedded")).toEqual([
			"/",
			"/nodes/n",
			"/settings",
		]);
	});

	it("escapes the id of the only node", () => {
		const node = create(NodeSummarySchema, { id: "bmc#1", name: "bmc" });
		expect(hrefs([node], "embedded")).toContain("/nodes/bmc%231");
	});

	it("shows remote for KVM or serial, from any node", () => {
		expect(hrefs([caps({ kvm: true })], "embedded")).toContain("/remote");
		expect(hrefs([caps({ serialConsole: true })], "embedded")).toContain(
			"/remote",
		);
		expect(
			hrefs([caps({}), caps({ serialConsole: true })], "embedded"),
		).toContain("/remote");
	});

	it("shows monitoring when a node advertises a metric", () => {
		const withMetric = caps({
			metrics: [{ id: "cpu", label: "CPU", type: SensorType.TEMPERATURE }],
		});
		expect(hrefs([withMetric], "embedded")).toContain("/monitoring");
		expect(hrefs([caps({})], "embedded")).not.toContain("/monitoring");
	});

	it("offers the event log on a fabric only", () => {
		expect(hrefs([caps({})], "fabric")).toContain("/logs");
		expect(hrefs([caps({})], "embedded")).not.toContain("/logs");
	});

	it("calls the node list System and opens the device when embedded", () => {
		const item = visibleNavItems([caps({})], "embedded")[1];
		expect(item.href).toBe("/nodes/n");
		expect(item.label()).toBe("System");
		expect(hrefs([caps({})], "fabric")).toContain("/nodes");
	});
});
