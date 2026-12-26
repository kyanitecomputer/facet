// SPDX-License-Identifier: Apache-2.0 OR MIT
// Copyright (c) The Kyanite Authors

import { Code, ConnectError } from "@connectrpc/connect";
import {
	NoRespondersError,
	RequestError,
	TimeoutError,
} from "@nats-io/nats-core";
import { describe, expect, it } from "vitest";
import { isUnanswered } from "./unanswered";

describe("isUnanswered", () => {
	it.each([
		["a timeout", new ConnectError("", Code.DeadlineExceeded)],
		[
			"a broken connection",
			ConnectError.from(new TypeError("Failed to fetch")),
		],
		["a NATS timeout", new TimeoutError()],
		["a broken NATS connection", new RequestError("connection closed")],
	])("is true for %s", (_, err) => {
		expect(isUnanswered(err)).toBe(true);
	});

	it.each([
		["a refusal", new ConnectError("", Code.PermissionDenied)],
		["an unknown error of the device", new ConnectError("", Code.Unknown)],
		[
			"no NATS responder",
			new RequestError("", { cause: new NoRespondersError("power.reset") }),
		],
	])("is false for %s", (_, err) => {
		expect(isUnanswered(err)).toBe(false);
	});
});
