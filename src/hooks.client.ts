import type { HandleClientError } from "@sveltejs/kit/hooks";
import { PUBLIC_OTEL_ENABLED } from "$app/env/public";

// Optional browser tracing starts as early as possible on the client. The
// flag is inlined at build time, so builds without it don't bundle the SDK.
if (PUBLIC_OTEL_ENABLED) {
	void import("#lib/telemetry/otel.ts").then((otel) => otel.initTelemetry());
}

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
