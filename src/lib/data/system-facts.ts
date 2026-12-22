// SPDX-License-Identifier: Apache-2.0 OR MIT
// Copyright (c) The Kyanite Authors

/** The identity a node reports about itself, as rows for `Facts`. */

import type { ManagedSystem } from "@kyanite/schema/schema/v1/system_pb";
import type { Fact } from "#lib/components/Facts.svelte";
import { m } from "#lib/paraglide/messages.js";

export function systemFacts(system: ManagedSystem): Fact[] {
	return [
		{ label: m.system_manufacturer(), value: system.manufacturer || "—" },
		{ label: m.switch_info_model(), value: system.model || "—" },
		{
			label: m.switch_info_serial(),
			value: system.serialNumber || "—",
			mono: true,
		},
		{
			label: m.switch_info_firmware(),
			value: system.firmwareVersion || "—",
			mono: true,
		},
	];
}
