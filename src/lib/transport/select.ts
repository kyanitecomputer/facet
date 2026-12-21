/**
 * select.ts — which transport adapters a build uses, decided by topology.
 *
 * Never an operator toggle: the topology is a property of the deployment the
 * bundle was built for.
 *
 *   - fabric: devices reached over a NATS fabric (Vein switches, a central
 *     host). NATS carries request/reply, telemetry and serial.
 *   - embedded: the bundle is served by the one device it manages (a BMC), so
 *     that device is the only node. Request/reply is ConnectRPC unary on the
 *     same origin; streams come from NATS only if the device has a NATS server.
 */

export type Topology = "embedded" | "fabric";

export interface TopologyInput {
	/** Explicit build-time override (`PUBLIC_TOPOLOGY`); anything else is ignored. */
	explicit: string;
	/** Board the build targets (`PUBLIC_BOARD_TARGET`). */
	boardTarget: string;
}

/**
 * The topology for a build: the explicit override when valid, otherwise a
 * Cairn (BMC) build is embedded and everything else is a fabric.
 */
export function selectTopology({
	explicit,
	boardTarget,
}: TopologyInput): Topology {
	if (explicit === "embedded" || explicit === "fabric") return explicit;
	return boardTarget === "cairn" ? "embedded" : "fabric";
}

/** How request/reply calls are carried. "none": no backend configured. */
export type RequestPath = "connect" | "nats" | "none";
/** How telemetry and serial are carried. "none": those surfaces get no data. */
export type StreamPath = "nats" | "none";

export interface TransportPlan {
	requests: RequestPath;
	streams: StreamPath;
}

export interface PlanInput {
	topology: Topology;
	/** `PUBLIC_NATS_WS_URL`, empty when the deployment has no NATS server. */
	natsUrl: string;
	/** In-process mock backend (`PUBLIC_USE_MOCK`). */
	mock: boolean;
}

/**
 * Which paths carry requests and streams. The mock stands in for a NATS fabric
 * under the fabric topology; under embedded it is a Connect backend with no
 * stream path, however `natsUrl` is set.
 */
export function planTransport({
	topology,
	natsUrl,
	mock,
}: PlanInput): TransportPlan {
	if (topology === "fabric") {
		const path = mock || natsUrl ? "nats" : "none";
		return { requests: path, streams: path };
	}
	return {
		requests: "connect",
		streams: !mock && natsUrl ? "nats" : "none",
	};
}
