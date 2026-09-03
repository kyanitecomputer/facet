/**
 * Product branding derived from the board this build targets.
 *
 * Facet is the shared UI, but each build controls one board and wears that
 * product's identity — its logo, name and favicon. The target is set at build
 * time via PUBLIC_BOARD_TARGET (see src/env.ts), so this resolves once and is
 * inlined; unknown values fall back to Vein.
 */

import { PUBLIC_BOARD_TARGET } from "$app/env/public";

export type BoardTarget = "vein" | "cairn";

export interface Brand {
	target: BoardTarget;
	/** Product name shown as the wordmark. */
	name: string;
	/** Path to the logo asset (transparent PNG in static/). */
	logo: string;
	/** Path to the favicon asset (square PNG in static/). */
	favicon: string;
}

const BRANDS: Record<BoardTarget, Brand> = {
	vein: {
		target: "vein",
		name: "Vein",
		logo: "/logo-vein.png",
		favicon: "/favicon-vein.png",
	},
	cairn: {
		target: "cairn",
		name: "Cairn",
		logo: "/logo-cairn.png",
		favicon: "/favicon-cairn.png",
	},
};

function resolveTarget(value: string): BoardTarget {
	return value === "cairn" ? "cairn" : "vein";
}

/** The active product brand for this build. */
export const brand: Brand = BRANDS[resolveTarget(PUBLIC_BOARD_TARGET)];
