/**
 * power.ts — Tier 2 power control (Redfish-aligned Reset) over the transport.
 *
 * Sends a `ManagementService.Reset` for a node and returns the resulting
 * PowerState the backend reports. Stateless helper (no rune store): the caller
 * holds the last result locally, mirroring how a real backend acknowledges an
 * accepted action. Transport is injectable for unit tests.
 */

import { create, fromBinary, toBinary } from "@bufbuild/protobuf";
import { Code, ConnectError } from "@connectrpc/connect";
import {
	PowerState,
	ResetRequestSchema,
	ResetResponseSchema,
	type ResetType,
} from "@kyanite/schema/schema/v1/system_pb";
import {
	NoRespondersError,
	PermissionViolationError,
	RequestError,
	TimeoutError,
} from "@nats-io/nats-core";
import { getTransport } from "#lib/nats.svelte.ts";
import type { TransportPort } from "#lib/transport/port.ts";
import { requestSubjects } from "#lib/transport/subjects.ts";

/** Request a power/reset action for a node; returns the resulting PowerState. */
export async function resetNode(
	nodeId: string,
	resetType: ResetType,
	transport: TransportPort | null = getTransport(),
): Promise<PowerState> {
	if (!transport) return PowerState.UNSPECIFIED;
	const request = toBinary(
		ResetRequestSchema,
		create(ResetRequestSchema, { id: nodeId, resetType }),
	);
	const replyBytes = await transport.request(
		requestSubjects.powerReset,
		request,
	);
	return fromBinary(ResetResponseSchema, replyBytes).powerState;
}

/**
 * Whether a request failed without a reply: it timed out or the connection
 * broke. The device may have acted on it all the same.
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
