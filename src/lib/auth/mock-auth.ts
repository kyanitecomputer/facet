/**
 * mock-auth.ts — in-process AuthService for dev/test/CI.
 *
 * Implements the real AuthService contract over a Connect router transport, so
 * the production client code path (createClient → login/getCurrentUser/logout)
 * runs unchanged against an in-memory backend — no HTTP server, no cookie. It
 * accepts admin/admin, and new/new for a user whose password must be changed
 * first, and mints a fake admin session.
 *
 * `getCurrentUser` goes by the cookie, simulating a valid HttpOnly refresh cookie
 * so reload-survival can be exercised in dev/e2e. Real auth (NATS auth callout,
 * passkeys, OIDC) lives in the backend. Dynamically imported only under
 * PUBLIC_USE_MOCK, so it is tree-shaken from production builds.
 */

import { timestampFromDate } from "@bufbuild/protobuf/wkt";
import {
	Code,
	ConnectError,
	createClient,
	createRouterTransport,
} from "@connectrpc/connect";
import { AuthService, UserRole } from "@kyanite/schema/schema/v1/auth_pb";
import type { AuthClient } from "#lib/transport/connect.ts";

/** Access-token lifetime handed out by the mock (5 minutes). */
const TOKEN_TTL_MS = 5 * 60 * 1000;

// The mock stands in for the backend's HttpOnly refresh cookie with an ordinary
// browser cookie it manages itself. It can't set HttpOnly from JS, but that is
// irrelevant for a simulation: it gives faithful reload-survival semantics — a
// fresh visit has no cookie (→ login), a post-login reload does (→ restored),
// and logout clears it.
const SESSION_COOKIE = "facet-mock-session";

/** Whether the mock session cookie is present (the mock data backend checks it too). */
export function hasSessionCookie(): boolean {
	return (
		typeof document !== "undefined" &&
		document.cookie.split("; ").some((c) => c.startsWith(`${SESSION_COOKIE}=`))
	);
}

/** The user of the session, with a "!" while the password must be changed. */
function sessionUser(): string | undefined {
	if (typeof document === "undefined") return undefined;
	return document.cookie
		.split("; ")
		.find((c) => c.startsWith(`${SESSION_COOKIE}=`))
		?.slice(SESSION_COOKIE.length + 1);
}

function setSessionCookie(user: string): void {
	if (typeof document !== "undefined") {
		// biome-ignore lint/suspicious/noDocumentCookie: mock stands in for the backend's session cookie
		document.cookie = `${SESSION_COOKIE}=${user}; path=/; SameSite=Strict`;
	}
}

function clearSessionCookie(): void {
	if (typeof document !== "undefined") {
		// biome-ignore lint/suspicious/noDocumentCookie: mock stands in for the backend's session cookie
		document.cookie = `${SESSION_COOKIE}=; path=/; Max-Age=0; SameSite=Strict`;
	}
}

function adminSession(user: string) {
	return {
		accessToken: "mock-access-token",
		expiresAt: timestampFromDate(new Date(Date.now() + TOKEN_TTL_MS)),
		username: user.replace("!", ""),
		role: UserRole.ADMIN,
		mustChangePassword: user.endsWith("!"),
	};
}

/**
 * Build a client backed by an in-process mock AuthService. It offers no single
 * sign-on unless `providers` says so, as nothing could complete one.
 */
export function createMockAuthClient(
	providers: { name: string; enabled: boolean }[] = [],
): AuthClient {
	const passwords = new Map([
		["admin", "admin"],
		["new", "new"],
	]);
	const transport = createRouterTransport((router) => {
		router.service(AuthService, {
			login({ username, password }) {
				if (passwords.get(username) !== password) {
					throw new ConnectError("invalid credentials", Code.Unauthenticated);
				}
				const user = password === "new" ? `${username}!` : username;
				setSessionCookie(user);
				return adminSession(user);
			},
			// Cookie-authed: reload restores the session, a fresh visit does not.
			getCurrentUser() {
				const user = sessionUser();
				if (!user) throw new ConnectError("no session", Code.Unauthenticated);
				return adminSession(user);
			},
			changePassword({ currentPassword, newPassword }) {
				const user = sessionUser()?.replace("!", "");
				if (!user) throw new ConnectError("no session", Code.Unauthenticated);
				if (passwords.get(user) !== currentPassword) {
					throw new ConnectError(
						"the current password is wrong",
						Code.PermissionDenied,
					);
				}
				if (newPassword.length < 12) {
					throw new ConnectError(
						"the password must have 12 to 128 characters",
						Code.InvalidArgument,
					);
				}
				passwords.set(user, newPassword);
				setSessionCookie(user);
				return {};
			},
			listOIDCProviders: () => ({ providers }),
			logout() {
				clearSessionCookie();
				return {};
			},
		});
	});
	return createClient(AuthService, transport);
}
