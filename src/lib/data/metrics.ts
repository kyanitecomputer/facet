/**
 * Metric tile model.
 *
 * What the dashboard and monitoring pages render per metric: built from a
 * node's advertised `MetricDescriptor` and its live telemetry (see
 * metric-tiles.ts). Each metric carries a stable `id` (`<nodeId>/<metricId>`)
 * so it can be starred onto the dashboard (see dashboard store).
 */

export type MetricStatus = "ok" | "warn" | "error";

export interface Metric {
	id: string;
	title: string;
	group: string;
	value: string;
	unit?: string;
	status: MetricStatus;
	/** Optional sparkline samples (most recent last). */
	series?: number[];
}
