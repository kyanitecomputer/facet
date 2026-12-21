/**
 * mj11-bmc.ts — the embedded single-node scenario: a Cairn BMC (Gigabyte
 * MJ11-EC1) that serves this bundle itself and has no NATS server.
 *
 * Capabilities are what such a device can honestly do today: power control and
 * the management settings. No KVM, serial or monitoring metrics (those need the
 * stream path), and it is not a switch. Pair with `PUBLIC_TOPOLOGY=embedded`.
 */

import {
	ListInventoryRequestSchema,
	ListInventoryResponseSchema,
	NodeAvailability,
	NodeKind,
} from "@kyanite/schema/schema/v1/node_pb";
import { requestSubjects } from "#lib/transport/subjects.ts";
import { managementRoutes, serialTargetsRoute } from "../management";
import { type MockScenario, type NodeProfile, route } from "../scenario";

const nodes: NodeProfile[] = [
	{ id: "mj11-bmc", kind: "bmc", cairn: { sensors: [], power: "on" } },
];

export const mj11Bmc: MockScenario = {
	name: "mj11-bmc",
	nodes,
	requests: {
		[requestSubjects.inventoryList]: route(
			ListInventoryRequestSchema,
			ListInventoryResponseSchema,
			() => ({
				nodes: [
					{
						id: "mj11-bmc",
						name: "mj11-bmc",
						kind: NodeKind.BMC,
						availability: NodeAvailability.ONLINE,
						uptimeSeconds: 93_784n,
						capabilities: {
							kvm: false,
							serialConsole: false,
							switchManagement: false,
							powerControl: true,
							metrics: [],
						},
					},
				],
			}),
		),
		...serialTargetsRoute([]),
		...managementRoutes({
			hostname: "mj11-bmc",
			ipAddress: "10.10.0.42/24",
			macAddress: "d8:5e:d3:00:4a:17",
			identity: {
				kind: NodeKind.BMC,
				manufacturer: "Gigabyte",
				model: "MJ11-EC1",
				serialNumber: "MJ11-0042-A1",
				firmwareVersion: "cairn 0.1.0",
			},
		}),
	},
};
