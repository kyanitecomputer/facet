// SPDX-License-Identifier: Apache-2.0 OR MIT
// Copyright (c) The Kyanite Authors

import type { NatsConnection } from "@nats-io/nats-core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
	connect,
	disconnect,
	getStatus,
	getTransport,
	useTransport,
} from "./nats.svelte";
import type { TransportPort } from "./transport/port";

const { wsconnect } = vi.hoisted(() => ({ wsconnect: vi.fn() }));
vi.mock("@nats-io/nats-core", () => ({ wsconnect }));

const URL = "wss://bmc.invalid/nats";
const reply = new Uint8Array([1]);
const requests: TransportPort = {
	kind: "connect",
	streams: false,
	request: async () => reply,
	subscribe: () => ({ unsubscribe() {} }),
	publish() {},
};

function fakeConnection() {
	const closed = Promise.withResolvers<void>();
	return {
		giveUp: () => closed.resolve(),
		close: vi.fn(async () => {}),
		drain: vi.fn(async () => {}),
		closed: () => closed.promise,
		async *status() {},
	};
}

let answer: PromiseWithResolvers<NatsConnection>;

beforeEach(() => {
	answer = Promise.withResolvers<NatsConnection>();
	wsconnect.mockReturnValue(answer.promise);
	vi.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => {
	disconnect();
	vi.restoreAllMocks();
});

describe("requests over another port", () => {
	it("work before and without NATS", async () => {
		const done = connect({ url: URL, requests });
		expect(getStatus()).toBe("connected");
		expect(getTransport()?.streams).toBe(false);
		expect(await getTransport()?.request("x", reply)).toEqual(reply);

		answer.reject(new Error("refused"));
		await done;
		expect(getStatus()).toBe("connected");
		expect(await getTransport()?.request("x", reply)).toEqual(reply);
	});

	it("gain the streams once NATS connects", async () => {
		const done = connect({ url: URL, requests });
		answer.resolve(fakeConnection() as unknown as NatsConnection);
		await done;
		expect(getTransport()?.streams).toBe(true);
		expect(await getTransport()?.request("x", reply)).toEqual(reply);
	});
});

describe("NATS only", () => {
	it("shows a failed connection", async () => {
		const done = connect({ url: URL });
		expect(getStatus()).toBe("connecting");
		answer.reject(new Error("refused"));
		await done;
		expect(getStatus()).toBe("error");
		expect(getTransport()).toBeNull();
	});

	it("shows an error when the client stops reconnecting", async () => {
		const connection = fakeConnection();
		answer.resolve(connection as unknown as NatsConnection);
		await connect({ url: URL });
		expect(getStatus()).toBe("connected");
		connection.giveUp();
		await vi.waitFor(() => expect(getStatus()).toBe("error"));
	});
});

it("closes a connection that opens after disconnect", async () => {
	const connection = fakeConnection();
	const done = connect({ url: URL });
	disconnect();
	answer.resolve(connection as unknown as NatsConnection);
	await done;
	expect(connection.close).toHaveBeenCalled();
	expect(getTransport()).toBeNull();
	expect(getStatus()).toBe("disconnected");
});

it("drops stream messages that arrive after disconnect", () => {
	let send: (payload: Uint8Array) => void = () => {};
	useTransport({
		...requests,
		streams: true,
		subscribe(_subject, onMessage) {
			send = onMessage;
			return { unsubscribe() {} };
		},
	});
	const received = vi.fn();
	getTransport()?.subscribe("telemetry.>", received);
	send(reply);
	disconnect();
	send(reply);
	expect(received).toHaveBeenCalledTimes(1);
});
