/**
 * nats.svelte.ts — reactive connection manager.
 *
 * Holds the transport port of the current session and its status: a NATS
 * WebSocket connection, a port that needs no connection of its own, or both.
 */

import { type NatsConnection, wsconnect } from "@nats-io/nats-core";
import { NatsTransport } from "./transport/nats-transport";
import type { TransportPort } from "./transport/port";
import { SessionTransport } from "./transport/session-transport";
import { SplitTransport } from "./transport/split-transport";

export type ConnectionStatus =
	| "disconnected"
	| "connecting"
	| "connected"
	| "error";

export interface ConnectOptions {
	/** WebSocket URL, e.g. `wss://bmc.local:443`. */
	url: string;
	/** Optional short-lived auth token. Omitted until auth lands. */
	token?: string;
	/**
	 * Serve request/reply from this port instead of NATS (the embedded topology:
	 * unary over Connect, streams over NATS). Unset: NATS carries everything.
	 */
	requests?: TransportPort;
}

let status = $state<ConnectionStatus>("disconnected");
let transport = $state.raw<TransportPort | null>(null);
let mockScenarioName = $state<string | null>(null);
let nc: NatsConnection | null = null;
let connections = 0;

export function getStatus(): ConnectionStatus {
	return status;
}

/** Active mock scenario name when the mock backend is in use, else null. */
export function getMockScenarioName(): string | null {
	return mockScenarioName;
}

/** The active transport port, or null when disconnected. */
export function getTransport(): TransportPort | null {
	return transport;
}

export function isConnected(): boolean {
	return status === "connected";
}

/** Returns a function that tells whether `disconnect` was called since. */
export function connectionGuard(): () => boolean {
	const mine = connections;
	return () => mine === connections;
}

/**
 * Connect to the NATS WebSocket endpoint. A failure shows in the status, unless
 * `requests` keeps everything but the streams working.
 */
export async function connect({
	url,
	token,
	requests,
}: ConnectOptions): Promise<void> {
	const isCurrent = connectionGuard();
	if (requests) useTransport(requests);
	else status = "connecting";

	let connection: NatsConnection;
	try {
		connection = await wsconnect({
			servers: url,
			token,
			maxReconnectAttempts: 5,
			reconnectTimeWait: 2000,
			pingInterval: 30_000,
		});
	} catch (err) {
		console.warn("no NATS connection:", err);
		if (isCurrent() && !requests) status = "error";
		return;
	}
	if (!isCurrent()) {
		void connection.close();
		return;
	}
	nc = connection;
	const nats = new NatsTransport(connection);
	useTransport(requests ? new SplitTransport(requests, nats) : nats);
	if (!requests) watchStatus(connection, isCurrent);
}

/**
 * Attach an already-built transport port that needs no connection of its own
 * (the Connect adapter: stateless HTTP). The env-driven choice of adapter lives
 * in `connection.ts`; this keeps `nats.svelte` free of build-time env imports
 * so it stays importable from unit tests.
 */
export function useTransport(port: TransportPort): void {
	transport = new SessionTransport(port, connectionGuard());
	status = "connected";
}

/** Attach an in-process mock transport (dev/test/CI) — no network. */
export function connectMock(
	mockTransport: TransportPort,
	scenarioName: string,
): void {
	useTransport(mockTransport);
	mockScenarioName = scenarioName;
}

/**
 * Drop the connection. Takes effect at once: NATS drains in the background, and
 * nothing that still arrives gets through.
 */
export function disconnect(): void {
	connections++;
	nc?.drain().catch(() => {
		// It was closed already.
	});
	nc = null;
	transport = null;
	mockScenarioName = null;
	status = "disconnected";
}

function watchStatus(
	connection: NatsConnection,
	isCurrent: () => boolean,
): void {
	void (async () => {
		for await (const s of connection.status()) {
			if (!isCurrent()) return;
			switch (s.type) {
				case "disconnect":
				case "error":
					status = "error";
					break;
				case "reconnecting":
					status = "connecting";
					break;
				case "reconnect":
					status = "connected";
					break;
			}
		}
	})();
	// It gives up after the last reconnect attempt.
	void connection.closed().then(() => {
		if (isCurrent()) status = "error";
	});
}
