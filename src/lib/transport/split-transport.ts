/**
 * split-transport.ts — request/reply from one port, streams from another.
 *
 * A node that serves unary calls over Connect and also has a NATS server (the
 * BMC once NATS lands) takes its requests from the Connect port and its
 * telemetry and serial streams from the NATS port.
 */

import type { RequestOptions, Subscription, TransportPort } from "./port";

export class SplitTransport implements TransportPort {
	readonly kind: TransportPort["kind"];
	readonly streams: boolean;

	constructor(
		private readonly requests: TransportPort,
		private readonly stream: TransportPort,
	) {
		this.kind = requests.kind;
		this.streams = stream.streams;
	}

	request(
		subject: string,
		payload: Uint8Array,
		opts?: RequestOptions,
	): Promise<Uint8Array> {
		return this.requests.request(subject, payload, opts);
	}

	subscribe(
		subject: string,
		onMessage: (payload: Uint8Array) => void,
	): Subscription {
		return this.stream.subscribe(subject, onMessage);
	}

	publish(subject: string, payload: Uint8Array): void {
		this.stream.publish(subject, payload);
	}
}
