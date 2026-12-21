import { create, type MessageInitShape } from "@bufbuild/protobuf";
import {
	type NodeCapabilitiesSchema,
	NodeKind,
	type NodeSummary,
	NodeSummarySchema,
} from "@kyanite/schema/schema/v1/node_pb";
import { SensorType } from "@kyanite/schema/schema/v1/sensor_pb";
import { describe, expect, it } from "vitest";
import { navItems, navSections, visibleNavSections } from "./nav";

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

	it("gives every item an icon and a message key", () => {
		for (const item of navItems) {
			expect(item.icon.length).toBeGreaterThan(0);
			expect(item.labelKey.length).toBeGreaterThan(0);
		}
	});

	it("flattens every section item in order", () => {
		expect(navItems).toEqual(navSections.flatMap((section) => section.items));
	});
});

describe("visibleNavSections", () => {
	const caps = (c: MessageInitShape<typeof NodeCapabilitiesSchema>) =>
		create(NodeSummarySchema, {
			id: "n",
			name: "n",
			kind: NodeKind.BMC,
			capabilities: c,
		});
	const hrefs = (nodes: NodeSummary[], topology: "embedded" | "fabric") =>
		visibleNavSections(nodes, topology).flatMap((s) =>
			s.items.map((i) => i.href),
		);

	it("shows only the unconditional items before the inventory arrives", () => {
		expect(hrefs([], "embedded")).toEqual(["/", "/nodes", "/settings"]);
	});

	it("hides remote and monitoring on a node that offers neither", () => {
		expect(hrefs([caps({ powerControl: true })], "embedded")).toEqual([
			"/",
			"/nodes",
			"/settings",
		]);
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

	it("drops a section that has no items left", () => {
		const sections = visibleNavSections([caps({})], "embedded");
		expect(sections.map((s) => s.labelKey)).toEqual([
			"nav_section_operate",
			"nav_section_system",
		]);
	});
});
