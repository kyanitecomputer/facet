// SPDX-License-Identifier: Apache-2.0 OR MIT
// Copyright (c) The Kyanite Authors

/**
 * session-transport.ts — a port that ends with its session.
 *
 * A reply can arrive after the user signed out, when the next one may already
 * be signed in. Passing it on would show the new user the old one's data, so
 * once the session is over requests reject and streams fall silent.
 */

import type { RequestOptions, Subscription, TransportPort } from "./port";

/** The session a request was made for ended before its reply. */
export class SessionEndedError extends Error {
	constructor() {
		super("the session has ended");
		this.name = "SessionEndedError";
	}
}

export class SessionTransport implements TransportPort {
	readonly kind: TransportPort["kind"];
	readonly streams: boolean;

	constructor(
		private readonly port: TransportPort,
		private readonly isCurrent: () => boolean,
	) {
		this.kind = port.kind;
		this.streams = port.streams;
	}

	async request(
		subject: string,
		payload: Uint8Array,
		opts?: RequestOptions,
	): Promise<Uint8Array> {
		this.check();
		try {
			return await this.port.request(subject, payload, opts);
		} finally {
			this.check();
		}
	}

	subscribe(
		subject: string,
		onMessage: (payload: Uint8Array) => void,
	): Subscription {
		return this.port.subscribe(subject, (payload) => {
			if (this.isCurrent()) onMessage(payload);
		});
	}

	publish(subject: string, payload: Uint8Array): void {
		this.check();
		this.port.publish(subject, payload);
	}

	private check(): void {
		if (!this.isCurrent()) throw new SessionEndedError();
	}
}
