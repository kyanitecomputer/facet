// SPDX-License-Identifier: Apache-2.0 OR MIT
// Copyright (c) The Kyanite Authors

/**
 * keep-alive.ts — keeps the session of someone who is working.
 *
 * The device ends a session that was not used for a while, 30 minutes by
 * default. Reading, typing and moving between pages need no call that would
 * count as a use, so they renew the session here. A tab that is merely open does
 * not: that is what the timeout is for.
 */

/** The least time between two renewals. */
export const RENEW_INTERVAL_MS = 60_000;

const ACTIVITY = ["pointerdown", "keydown", "wheel", "popstate"] as const;

/**
 * Call `renew` when the user does something, at most once per interval. The
 * session counts as used now. Returns the undo.
 */
export function keepAlive(renew: () => Promise<void>): () => void {
	let last = performance.now();
	const onActivity = () => {
		const now = performance.now();
		if (now - last < RENEW_INTERVAL_MS) return;
		last = now;
		void renew();
	};
	const options = { capture: true, passive: true };
	for (const type of ACTIVITY) addEventListener(type, onActivity, options);
	return () => {
		for (const type of ACTIVITY) removeEventListener(type, onActivity, options);
	};
}
