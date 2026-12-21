/**
 * otel.ts — optional OpenTelemetry browser tracing for the SPA.
 *
 * Facet's backend already speaks OTLP, so emitting browser traces lets a single
 * collector stitch together the full picture: UI interaction → fetch → NATS →
 * hardware change. Tracing is opt-in and configured entirely through build-time
 * public env vars (see `src/env.ts`), so when disabled the exporter and SDK are
 * dead-code-eliminated from the bundle.
 *
 * Kept deliberately minimal: document-load + fetch auto-instrumentation over an
 * OTLP/HTTP exporter. Manual spans can be created via `getTracer()`.
 */

import { type Tracer, trace } from "@opentelemetry/api";
import { DocumentLoadInstrumentation } from "@opentelemetry/browser-instrumentation/experimental/document-load";
import { FetchInstrumentation } from "@opentelemetry/browser-instrumentation/experimental/fetch";
import { startTracesSdk } from "@opentelemetry/browser-sdk/traces";
import {
	PUBLIC_OTEL_ENABLED,
	PUBLIC_OTEL_EXPORTER_OTLP_ENDPOINT,
	PUBLIC_OTEL_SERVICE_NAME,
} from "$app/env/public";

const TRACER_NAME = "facet-webui";

let started = false;

/** Whether browser tracing is enabled for this build. */
export function telemetryEnabled(): boolean {
	return PUBLIC_OTEL_ENABLED;
}

/**
 * Initialise browser tracing. Idempotent and a no-op outside the browser or
 * when `PUBLIC_OTEL_ENABLED` is false.
 */
export function initTelemetry(): void {
	if (started || !PUBLIC_OTEL_ENABLED || typeof window === "undefined") return;
	started = true;

	const endpoint = PUBLIC_OTEL_EXPORTER_OTLP_ENDPOINT;
	const { tracerProvider } = startTracesSdk({
		serviceName: PUBLIC_OTEL_SERVICE_NAME,
		exportConfig: { url: endpoint },
	});
	if (!tracerProvider) return;

	new DocumentLoadInstrumentation().enable({ tracerProvider });
	// Avoid tracing the exporter's own requests to prevent feedback loops.
	new FetchInstrumentation({ ignoreUrls: [endpoint] }).enable({
		tracerProvider,
	});
}

/** Returns the application tracer for creating manual spans. */
export function getTracer(): Tracer {
	return trace.getTracer(TRACER_NAME);
}
