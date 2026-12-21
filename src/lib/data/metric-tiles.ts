/**
 * metric-tiles.ts — advertised metrics as renderable tiles.
 *
 * Joins what the nodes advertise (capabilities.ts) with the live telemetry
 * buffered per node and sensor (fabric.svelte.ts). Reads reactive state, so
 * call it from a `$derived` or template.
 */

import { SensorType } from "@kyanite/schema/schema/v1/sensor_pb";
import { m } from "#lib/paraglide/messages.js";
import { type AdvertisedMetric, metricGroup } from "./capabilities";
import { getSensor } from "./fabric.svelte";
import type { Metric } from "./metrics";

const SPARKLINE_POINTS = 32;

/** Value as shown on a tile: whole numbers for frequencies, else one decimal. */
export function formatMetricValue(value: number, type: SensorType): string {
	return type === SensorType.FREQUENCY ? value.toFixed(0) : value.toFixed(1);
}

function groupLabel(group: ReturnType<typeof metricGroup>): string {
	switch (group) {
		case "thermal":
			return m.metric_group_thermal();
		case "power":
			return m.metric_group_power();
		case "compute":
			return m.metric_group_compute();
		default:
			return m.metric_group_other();
	}
}

/**
 * The tile for an advertised metric. The node name prefixes the title when the
 * fleet has more than one node, so equal metrics stay apart.
 */
export function metricTile(
	advertised: AdvertisedMetric,
	multiNode: boolean,
): Metric {
	const { descriptor } = advertised;
	const series = getSensor(advertised.nodeId, descriptor.id);
	const last = series?.values.at(-1);
	return {
		id: advertised.key,
		title: multiNode
			? `${advertised.nodeName} · ${descriptor.label}`
			: descriptor.label,
		group: groupLabel(metricGroup(descriptor.type)),
		value:
			last === undefined
				? m.metric_no_data()
				: formatMetricValue(last, descriptor.type),
		unit: descriptor.unit || undefined,
		status: "ok",
		series:
			series && series.values.length > 1
				? series.values.slice(-SPARKLINE_POINTS)
				: undefined,
	};
}
