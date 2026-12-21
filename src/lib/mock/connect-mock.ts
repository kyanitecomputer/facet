/**
 * connect-mock.ts — the mock scenario served as a Connect backend.
 *
 * Registers each of a scenario's request routes as the unary RPC it maps to
 * (transport/rpc.ts) on an in-process Connect router, so the real
 * `ConnectTransport` runs unchanged against the same mock data the NATS-style
 * `MockTransport` serves. Only the byte pipe underneath differs.
 */

import type { DescService } from "@bufbuild/protobuf";
import {
	Code,
	ConnectError,
	createRouterTransport,
	type Interceptor,
	type ServiceImpl,
	type Transport,
} from "@connectrpc/connect";
import { rpcFor } from "#lib/transport/rpc.ts";
import type { MockScenario } from "./scenario";

export interface MockConnectOptions {
	/**
	 * When set, calls fail as unauthenticated while it returns false — the mock
	 * of a backend that has lost the session cookie.
	 */
	hasSession?: () => boolean;
}

type Handler = (request: unknown) => unknown;

function requireSession(hasSession: () => boolean): Interceptor {
	return (next) => (req) => {
		if (!hasSession()) {
			throw new ConnectError("no session", Code.Unauthenticated);
		}
		return next(req);
	};
}

/** An in-process Connect transport answering from `scenario`'s request routes. */
export function createMockConnectTransport(
	scenario: MockScenario,
	opts: MockConnectOptions = {},
): Transport {
	const services = new Map<DescService, Record<string, Handler>>();
	for (const [subject, handler] of Object.entries(scenario.requests ?? {})) {
		const method = rpcFor(subject);
		if (!method) continue;
		const impl = services.get(method.parent) ?? {};
		impl[method.localName] = (request) => handler.handle(request as never);
		services.set(method.parent, impl);
	}

	return createRouterTransport(
		(router) => {
			for (const [service, impl] of services) {
				router.service(
					service,
					impl as unknown as Partial<ServiceImpl<DescService>>,
				);
			}
		},
		{
			router: {
				interceptors: opts.hasSession ? [requireSession(opts.hasSession)] : [],
			},
		},
	);
}
