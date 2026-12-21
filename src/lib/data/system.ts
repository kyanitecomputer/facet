/**
 * system.ts — identity and current power state of a managed node.
 *
 * `ManagementService.GetSystem`: the Redfish-derived detail a node reports
 * about itself. Gives the node page its power state on load instead of only
 * after an action. Transport is injectable for unit tests.
 */

import { create, fromBinary, toBinary } from "@bufbuild/protobuf";
import {
	GetSystemRequestSchema,
	GetSystemResponseSchema,
	type ManagedSystem,
} from "@kyanite/schema/schema/v1/system_pb";
import { getTransport } from "#lib/nats.svelte.ts";
import type { TransportPort } from "#lib/transport/port.ts";
import { requestSubjects } from "#lib/transport/subjects.ts";

/** Request a node's system detail; null when unavailable or not reported. */
export async function fetchSystem(
	nodeId: string,
	transport: TransportPort | null = getTransport(),
): Promise<ManagedSystem | null> {
	if (!transport) return null;
	try {
		const request = toBinary(
			GetSystemRequestSchema,
			create(GetSystemRequestSchema, { id: nodeId }),
		);
		const replyBytes = await transport.request(
			requestSubjects.systemGet,
			request,
		);
		return fromBinary(GetSystemResponseSchema, replyBytes).system ?? null;
	} catch {
		return null;
	}
}
