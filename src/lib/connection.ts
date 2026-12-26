/**
 * connection.ts — env-driven auth + backend wiring.
 *
 * Splits the two concerns the SPA bootstraps from build-time env:
 *
 *   - bootstrapAuth(): install the authenticator backing the login page.
 *   - connectBackend(token): open the transport AFTER sign-in, as planned by
 *     the build's topology (transport/select.ts): NATS for a fabric, ConnectRPC
 *     for an embedded single node (plus NATS streams if it has a server). The
 *     mock stands in for either.
 *
 * Keeping the env reads here (not in auth.svelte/nats.svelte) keeps those
 * modules unit-testable, and keeps the mock + its authenticator behind dynamic
 * imports so they are tree-shaken from production builds.
 *
 * Auth flow (see facet-architecture.md §4): login mints one session token →
 * connectBackend attaches it → token rotation will drive reconnect-with-new-creds.
 */

import {
	PUBLIC_BOARD_TARGET,
	PUBLIC_MOCK_SCENARIO,
	PUBLIC_NATS_WS_URL,
	PUBLIC_TOPOLOGY,
	PUBLIC_USE_MOCK,
} from "$app/env/public";
import {
	type Credentials,
	changePassword,
	expireSession,
	getSession,
	type LoginResult,
	login,
	logout,
	type PasswordResult,
	registerAuthClient,
	renew,
	restore,
} from "./auth/auth.svelte";
import { clearFabric, loadInventory } from "./data/fabric.svelte";
import { clearSettings } from "./data/settings.svelte";
import { clearSwitch } from "./data/switch.svelte";
import {
	connect,
	connectionGuard,
	connectMock,
	disconnect,
	useTransport,
} from "./nats.svelte";
import { ConnectTransport } from "./transport/connect-transport";
import {
	planTransport,
	selectTopology,
	type Topology,
} from "./transport/select";

/** Same-origin HTTP base for the ConnectRPC services (Cairn/Vein mux). */
const CONNECT_BASE_URL = "/api/connect";

const topology = selectTopology({
	explicit: PUBLIC_TOPOLOGY,
	boardTarget: PUBLIC_BOARD_TARGET,
});

/** Topology this build was made for (embedded single node, or NATS fabric). */
export function getTopology(): Topology {
	return topology;
}

let authBootstrapped = false;

/** Install the env-appropriate AuthService client once, on app load. */
export async function bootstrapAuth(): Promise<void> {
	if (authBootstrapped) return;
	authBootstrapped = true;

	if (PUBLIC_USE_MOCK) {
		const { createMockAuthClient } = await import("./auth/mock-auth");
		registerAuthClient(createMockAuthClient());
		return;
	}

	const { createAuthClient } = await import("./transport/connect");
	registerAuthClient(createAuthClient(CONNECT_BASE_URL));
}

/** Disconnect and forget what was loaded: the next user may see less. */
function closeBackend(): void {
	disconnect();
	clearFabric();
	clearSettings();
	clearSwitch();
}

/** Open the backend transport after sign-in, as the topology plans it. */
export async function connectBackend(token?: string): Promise<void> {
	closeBackend();
	const isCurrent = connectionGuard();
	/** The session cookie was rejected on a data call: sign out locally. */
	const onUnauthenticated = () => {
		if (!isCurrent()) return;
		expireSession();
		closeBackend();
	};
	const plan = planTransport({
		topology,
		natsUrl: PUBLIC_NATS_WS_URL,
		mock: PUBLIC_USE_MOCK,
	});

	if (PUBLIC_USE_MOCK) {
		const mock = await import("./mock");
		if (!isCurrent()) return;
		const scenario = mock.resolveScenario(
			PUBLIC_MOCK_SCENARIO ||
				(plan.requests === "connect" ? "mj11-bmc" : "rack-mixed"),
		);
		if (plan.requests === "connect") {
			const { hasSessionCookie } = await import("./auth/mock-auth");
			if (!isCurrent()) return;
			const backend = mock.createMockConnectTransport(scenario, {
				hasSession: hasSessionCookie,
			});
			connectMock(
				new ConnectTransport(backend, { onUnauthenticated, isCurrent }),
				scenario.name,
			);
		} else {
			connectMock(mock.createMockTransport(scenario), scenario.name);
		}
	} else if (plan.requests === "connect") {
		const { createHttpTransport } = await import("./transport/connect");
		if (!isCurrent()) return;
		const requests = new ConnectTransport(
			createHttpTransport(CONNECT_BASE_URL, { binary: true }),
			{ onUnauthenticated, isCurrent },
		);
		if (plan.streams === "nats") {
			// Not awaited: only the streams depend on it.
			void connect({ url: PUBLIC_NATS_WS_URL, token, requests });
		} else {
			useTransport(requests);
		}
	} else if (plan.requests === "nats") {
		await connect({ url: PUBLIC_NATS_WS_URL, token });
	} else {
		return;
	}

	// The nav and the dashboard are driven by what the nodes advertise.
	void loadInventory();
}

/**
 * Open the backend for the session. Not while the password must be changed: the
 * device refuses every call until then.
 */
async function openBackend(): Promise<void> {
	const session = getSession();
	if (!session || session.mustChangePassword) closeBackend();
	else await connectBackend(session.accessToken);
}

/** Sign in: authenticate, then open the backend with the minted access token. */
export async function signIn(creds: Credentials): Promise<LoginResult> {
	await bootstrapAuth();
	const result = await login(creds);
	if (result.ok) await openBackend();
	return result;
}

/**
 * Restore a session on boot. The HttpOnly refresh cookie authorizes a
 * GetCurrentUser that re-mints the access token, so reloads need no re-login.
 * Opens the backend on success. Returns whether a session is now active.
 */
export async function restoreSession(): Promise<boolean> {
	await bootstrapAuth();
	const ok = await restore();
	if (ok) await openBackend();
	return ok;
}

/**
 * Use the session, which keeps it open, and follow what somebody else changed:
 * it may be over, or the password may have to be changed now.
 */
export async function renewSession(): Promise<void> {
	const before = getSession()?.mustChangePassword;
	if (!(await renew())) {
		expireSession();
		closeBackend();
		return;
	}
	const session = getSession();
	if (session && session.mustChangePassword !== before) await openBackend();
}

/** Change the own password, and open the backend if that was in the way. */
export async function replacePassword(
	current: string,
	next: string,
): Promise<PasswordResult> {
	const result = await changePassword(current, next);
	if (result.ok) {
		await openBackend();
		return result;
	}
	if (result.error === "rejected" || result.error === "throttled") {
		return result;
	}
	// Ask the device how things are now, instead of changing it again. The
	// current password is also wrong if the browser sent the change twice.
	await renewSession();
	return getSession()?.mustChangePassword === false ? { ok: true } : result;
}

/** Sign out: drop everything of the session, then revoke it server-side. */
export async function signOut(): Promise<void> {
	closeBackend();
	await logout();
}
