// SPDX-License-Identifier: Apache-2.0 OR MIT
// Copyright (c) The Kyanite Authors

import { Code, ConnectError } from "@connectrpc/connect";
import {
	NoRespondersError,
	PermissionViolationError,
	RequestError,
	TimeoutError,
} from "@nats-io/nats-core";

/**
 * Whether a request failed without a reply: it timed out or the connection
 * broke. The device may have acted on it all the same, so a change must not be
 * repeated blindly: read the state again and say that it is unclear.
 */
export function isUnanswered(err: unknown): boolean {
	if (err instanceof ConnectError) {
		return (
			err.code === Code.DeadlineExceeded ||
			err.code === Code.Canceled ||
			// What fetch throws for a network error.
			err.cause instanceof TypeError
		);
	}
	if (err instanceof RequestError) {
		return !(
			err.cause instanceof NoRespondersError ||
			err.cause instanceof PermissionViolationError
		);
	}
	return err instanceof TimeoutError;
}
