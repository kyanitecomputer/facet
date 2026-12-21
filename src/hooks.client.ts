import type { HandleClientError } from "@sveltejs/kit/hooks";
import { initTelemetry } from "#lib/telemetry/otel.ts";

// Initialise optional browser tracing as early as possible on the client. This
// is a no-op unless PUBLIC_OTEL_ENABLED is set at build time.
initTelemetry();

/**
 * Client-side error handler. SvelteKit 3 passes every error here, `error()`
 * throws and framework errors such as unknown routes included; those keep
 * their own status and message. Errors thrown by our code are logged for
 * DevTools and get a safe message for `+error.svelte`.
 */
export const handleError: HandleClientError = ({ kind, error }) => {
	if (kind !== "unknown") {
		return;
	}
	console.error("[facet] unhandled client error", error);
	const message =
		error instanceof Error ? error.message : "An unexpected error occurred";
	return { message };
};
