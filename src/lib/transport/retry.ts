// SPDX-License-Identifier: Apache-2.0 OR MIT
// Copyright (c) The Kyanite Authors

import { Code, ConnectError } from "@connectrpc/connect";

/** Long enough for the device to finish the change of a password. */
const PAUSE_MS = 500;

/**
 * Make a call once more if the device does not know its session. While a
 * session changes the password of its account, the device refuses its other
 * calls for a moment, which does not mean that the session is over.
 *
 * That is safe for changes, as a refused call was not carried out. It is not for
 * a login, which would count as two failed ones. `isCurrent` tells whether the
 * session the call was made for still is the one of the page.
 */
export async function retryUnauthenticated<T>(
	call: () => Promise<T>,
	isCurrent: () => boolean,
): Promise<T> {
	try {
		return await call();
	} catch (err) {
		if (ConnectError.from(err).code !== Code.Unauthenticated) throw err;
		await new Promise((resolve) => setTimeout(resolve, PAUSE_MS));
		if (!isCurrent()) throw err;
		return call();
	}
}
