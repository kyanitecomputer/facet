/**
 * connect.ts — ConnectRPC over HTTP, same origin, cookie authenticated.
 *
 * The backend's HttpOnly `__Host-` session cookie is the credential for every
 * call (`credentials: "include"` sends and stores it); it never reaches JS and
 * no bearer header is attached. CSRF is covered by SameSite=Strict plus the
 * `Connect-Protocol-Version` header connect-web adds to every request, which a
 * cross-site form cannot set.
 *
 * Two clients are built on this: the AuthService client below (login, session
 * restore, logout) and the request/reply data path (connect-transport.ts).
 */

import { type Client, createClient, type Transport } from "@connectrpc/connect";
import { createConnectTransport } from "@connectrpc/connect-web";
import { AuthService } from "@kyanite/schema/schema/v1/auth_pb";

/** For every call: a device that accepts the connection may still not answer. */
const TIMEOUT_MS = 10_000;

/**
 * For a login and a change of the password: the device computes one or three
 * hashes of 2 s for it, and waits up to 5 s for others before each.
 */
export const PASSWORD_TIMEOUT_MS = 30_000;

/** Typed client for the generated AuthService. */
export type AuthClient = Client<typeof AuthService>;

export interface HttpTransportOptions {
	/** Encode messages as binary protobuf instead of JSON. */
	binary?: boolean;
}

/** Connect transport over HTTP at `baseUrl` (e.g. "/api/connect"). */
export function createHttpTransport(
	baseUrl: string,
	opts: HttpTransportOptions = {},
): Transport {
	return createConnectTransport({
		baseUrl,
		defaultTimeoutMs: TIMEOUT_MS,
		useBinaryFormat: opts.binary ?? false,
		fetch: apiFetch,
	});
}

/**
 * Fetch with the session cookie. A failure that is no Connect error comes from
 * something else than the API, and throws like a broken connection. After one,
 * Chromium sends even a POST again by itself: if the web UI was turned off,
 * Redfish then answers it with its own 401, which says nothing about the session
 * here, nor about what the first request did.
 */
const apiFetch: typeof fetch = async (input, init) => {
	const res = await fetch(input, { ...init, credentials: "include" });
	if (res.ok || (await isConnectError(res.clone()))) return res;
	throw new TypeError(`HTTP ${res.status}, not from the API`);
};

async function isConnectError(res: Response): Promise<boolean> {
	try {
		const body: unknown = await res.json();
		return typeof (body as { code?: unknown } | null)?.code === "string";
	} catch {
		return false;
	}
}

/** Real AuthService client over HTTP at `baseUrl` (e.g. "/api/connect"). */
export function createAuthClient(baseUrl: string): AuthClient {
	return createClient(AuthService, createHttpTransport(baseUrl));
}
