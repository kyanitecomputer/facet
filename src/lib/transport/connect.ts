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
		// Carry the HttpOnly session cookie on every call.
		fetch: (input, init) => fetch(input, { ...init, credentials: "include" }),
	});
}

/** Real AuthService client over HTTP at `baseUrl` (e.g. "/api/connect"). */
export function createAuthClient(baseUrl: string): AuthClient {
	return createClient(AuthService, createHttpTransport(baseUrl));
}
