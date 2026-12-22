// SPDX-License-Identifier: Apache-2.0 OR MIT
// Copyright (c) The Kyanite Authors

/**
 * What a build shows of its vendor and product. Each brand is a directory with
 * one module per product (`cairn.ts`, `vein.ts`) exporting a `brand`, plus its
 * images and `accent.css`. scripts/brand.ts resolves `#brand` to one of them,
 * so nothing of the others is bundled.
 */
export interface Brand {
	vendor: string;
	/** Product name: the wordmark and the page titles. */
	name: string;
	logo: string;
	/** Logo for the dark scheme, if the usual one does not work on it. */
	logoDark?: string;
	favicon: string;
	/** Product picture on the login page; without one it shows only the board. */
	loginImage?: string;
}
