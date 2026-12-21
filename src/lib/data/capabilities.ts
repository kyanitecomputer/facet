/**
 * capabilities.ts — what the discovered nodes advertise, aggregated.
 *
 * Facet renders only the surfaces some node supports. These helpers fold the
 * per-node `NodeCapabilities` of the inventory into the questions the shell
 * asks: is there anything to watch, anything to reach remotely, and which
 * metric tiles does the fleet offer. On an embedded single node the inventory
 * is that one device, so the same code answers for it.
 */

import type {
	MetricDescriptor,
	NodeSummary,
} from "@kyanite/schema/schema/v1/node_pb";
import { SensorType } from "@kyanite/schema/schema/v1/sensor_pb";

/** Telemetry buffer key: sensor ids are only unique within a node. */
export function sensorKey(nodeId: string, sensorId: string): string {
	return `${nodeId}/${sensorId}`;
}

/** One metric a node advertises, with the node it belongs to. */
export interface AdvertisedMetric {
	/** Stable across nodes: `<nodeId>/<metricId>` (also the telemetry buffer key). */
	key: string;
	nodeId: string;
	nodeName: string;
	descriptor: MetricDescriptor;
}

/** Every metric advertised by any node, in inventory order. */
export function advertisedMetrics(
	nodes: readonly NodeSummary[],
): AdvertisedMetric[] {
	return nodes.flatMap((node) =>
		(node.capabilities?.metrics ?? []).map((descriptor) => ({
			key: sensorKey(node.id, descriptor.id),
			nodeId: node.id,
			nodeName: node.name,
			descriptor,
		})),
	);
}

/** Whether any node advertises monitoring metrics. */
export function supportsMonitoring(nodes: readonly NodeSummary[]): boolean {
	return nodes.some((n) => (n.capabilities?.metrics.length ?? 0) > 0);
}

/** Whether any node offers remote control (KVM or serial console). */
export function supportsRemote(nodes: readonly NodeSummary[]): boolean {
	return nodes.some(
		(n) => n.capabilities?.kvm || n.capabilities?.serialConsole,
	);
}

export type MetricGroup = "thermal" | "power" | "compute" | "other";

/** Dashboard/monitoring group a sensor type is listed under. */
export function metricGroup(type: SensorType): MetricGroup {
	switch (type) {
		case SensorType.TEMPERATURE:
		case SensorType.FAN_SPEED:
			return "thermal";
		case SensorType.VOLTAGE:
		case SensorType.CURRENT:
		case SensorType.POWER:
			return "power";
		case SensorType.UTILIZATION:
		case SensorType.FREQUENCY:
			return "compute";
		default:
			return "other";
	}
}
