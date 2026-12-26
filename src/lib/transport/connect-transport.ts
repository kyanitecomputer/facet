/**
 * connect-transport.ts — ConnectRPC adapter for the transport port.
 *
 * Serves the request/reply subjects as unary RPCs on the schema's Connect
 * services (see rpc.ts), so the data layer is the same code whether the node is
 * reached over NATS or over HTTP. This is the data path of an embedded single
 * node with no NATS server (a BMC): same origin, authenticated by the session
 * cookie.
 *
 * Connect unary has no pub/sub, so there is no stream path here: `subscribe`
 * is inert and `publish` throws. Streams (telemetry, serial) come from NATS
 * when a node has it, composed in by split-transport.ts; without it the
 * surfaces that need them are hidden through the node's capabilities.
 */

import { fromBinary, toBinary } from "@bufbuild/protobuf";
import { Code, ConnectError, type Transport } from "@connectrpc/connect";
import type { RequestOptions, Subscription, TransportPort } from "./port";
import { retryUnauthenticated } from "./retry";
import { rpcFor } from "./rpc";

/** Raised for a subject that has no Connect mapping (a programming error). */
export class UnsupportedSubjectError extends Error {
	constructor(readonly subject: string) {
		super(`no Connect RPC is mapped to subject "${subject}"`);
		this.name = "UnsupportedSubjectError";
	}
}

export interface ConnectTransportOptions {
	/**
	 * Called when a call is rejected as unauthenticated: the session cookie is
	 * gone (idle timeout, logout elsewhere, restart). The error is still thrown.
	 */
	onUnauthenticated?: () => void;
	/** Whether the session of this transport still is the one of the page. */
	isCurrent?: () => boolean;
}

const inertSubscription: Subscription = { unsubscribe() {} };

export class ConnectTransport implements TransportPort {
	readonly kind = "connect" as const;
	readonly streams = false;

	constructor(
		private readonly transport: Transport,
		private readonly opts: ConnectTransportOptions = {},
	) {}

	async request(
		subject: string,
		payload: Uint8Array,
		opts: RequestOptions = {},
	): Promise<Uint8Array> {
		const method = rpcFor(subject);
		if (!method) throw new UnsupportedSubjectError(subject);

		try {
			const res = await retryUnauthenticated(
				() =>
					this.transport.unary(
						method,
						undefined,
						opts.timeoutMs,
						undefined,
						fromBinary(method.input, payload),
					),
				this.opts.isCurrent ?? (() => true),
			);
			return toBinary(method.output, res.message);
		} catch (err) {
			if (
				ConnectError.from(err).code === Code.Unauthenticated &&
				this.opts.onUnauthenticated
			) {
				this.opts.onUnauthenticated();
			}
			throw err;
		}
	}

	subscribe(
		_subject: string,
		_onMessage: (payload: Uint8Array) => void,
	): Subscription {
		return inertSubscription;
	}

	publish(subject: string, _payload: Uint8Array): void {
		throw new Error(
			`cannot publish to "${subject}": the Connect transport has no stream path`,
		);
	}
}
