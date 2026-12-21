/**
 * port.ts — the single typed transport port.
 *
 * Per facet-architecture.md, the frontend talks to the backend through one
 * transport port with pluggable adapters, selected by capability/topology
 * rather than an operator toggle (see select.ts):
 *
 *   - NATS adapter (over WebSocket) — pub/sub, request/reply. The
 *     path of a fabric: request/reply, telemetry and serial all ride it.
 *   - ConnectRPC adapter — unary calls over HTTP on the same origin, cookie
 *     authenticated. The path of an embedded single node (a BMC) that has no
 *     NATS server; it carries request/reply only (see connect-transport.ts).
 *
 * Payloads are raw protobuf bytes; typed encode/decode and protovalidate live
 * one layer up (see src/lib/proto/). Keeping the port byte-oriented lets both
 * adapters share the exact same wire contract.
 */

export type TransportKind = "nats" | "connect";

export interface RequestOptions {
	/** Reply timeout in milliseconds. */
	timeoutMs?: number;
}

/** Handle returned by `subscribe`; call `unsubscribe` to stop the stream. */
export interface Subscription {
	unsubscribe(): void;
}

export interface TransportPort {
	/** Which adapter backs this port. */
	readonly kind: TransportKind;

	/**
	 * Whether `subscribe`/`publish` deliver anything. False on a port without a
	 * stream path (Connect unary only): subscriptions are inert there and
	 * publishing throws, so callers can skip stream setup altogether.
	 */
	readonly streams: boolean;

	/** Request/reply: send `payload` to `subject` and await a single reply. */
	request(
		subject: string,
		payload: Uint8Array,
		opts?: RequestOptions,
	): Promise<Uint8Array>;

	/** Subscribe to `subject`, invoking `onMessage` for each received payload. */
	subscribe(
		subject: string,
		onMessage: (payload: Uint8Array) => void,
	): Subscription;

	/** Fire-and-forget publish of `payload` to `subject`. */
	publish(subject: string, payload: Uint8Array): void;
}
