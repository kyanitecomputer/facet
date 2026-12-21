/** Shared formatting for node rows and cards. */

import { NodeAvailability } from "@kyanite/schema/schema/v1/node_pb";
import { m } from "#lib/paraglide/messages.js";

/** Uptime as "3d 4h", or hours only below a day. */
export function formatUptime(seconds: bigint): string {
	const total = Number(seconds);
	const days = Math.floor(total / 86_400);
	const hours = Math.floor((total % 86_400) / 3_600);
	return days > 0 ? `${days}d ${hours}h` : `${hours}h`;
}

/** Localized availability label. */
export function availabilityLabel(availability: NodeAvailability): string {
	switch (availability) {
		case NodeAvailability.ONLINE:
			return m.node_availability_online();
		case NodeAvailability.OFFLINE:
			return m.node_availability_offline();
		case NodeAvailability.DEGRADED:
			return m.node_availability_degraded();
		default:
			return m.node_availability_unknown();
	}
}
