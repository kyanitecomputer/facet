// SPDX-License-Identifier: Apache-2.0 OR MIT
// Copyright (c) The Kyanite Authors

/** Runs `action`, now or once the user agreed to lose what is unsaved. */
type LeaveGuard = (action: () => void) => void;

let current: LeaveGuard | undefined;

/** Let a page ask before actions that lose its edits. Returns the undo. */
export function setLeaveGuard(guard: LeaveGuard): () => void {
	current = guard;
	return () => {
		current = undefined;
	};
}

/** Run an action of the user's that leaves the page without navigating. */
export function leaveWith(action: () => void): void {
	if (current) current(action);
	else action();
}
