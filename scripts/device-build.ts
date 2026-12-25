// SPDX-License-Identifier: Apache-2.0 OR MIT
// Copyright (c) The Kyanite Authors

import type { Config } from "@sveltejs/kit/vite";
import { selectTopology } from "../src/lib/transport/select.ts";

type Directives = NonNullable<NonNullable<Config["csp"]>["directives"]>;
type Sources = NonNullable<Directives["connect-src"]>;

/** The origin of an absolute URL; a path is on the origin of the page. */
function origin(url: string | undefined): Sources {
	if (!url || !URL.canParse(url)) return [];
	const { protocol, host } = new URL(url);
	// The type has no hosts without a dot.
	return [`${protocol}//${host}`] as Sources;
}

/**
 * The options of a build that the device it manages serves (the embedded
 * topology); none for another one.
 *
 * The script is one file. Every connection costs the CPU of a BMC a TLS
 * handshake, and with one file per module a browser opens dozens of them while
 * it does not trust the certificate.
 *
 * The policy goes into index.html, as its hash changes with each build. A server
 * can send the same as a header, and add `frame-ancestors`, which a page cannot
 * set.
 */
export function deviceBuild(
	env: Record<string, string>,
): Pick<Config, "csp" | "output"> {
	const topology = selectTopology({
		explicit: env.PUBLIC_TOPOLOGY?.trim() ?? "",
		boardTarget: env.PUBLIC_BOARD_TARGET?.trim() ?? "",
	});
	if (topology !== "embedded") return {};
	return {
		output: { bundleStrategy: "single" },
		csp: {
			mode: "hash",
			directives: {
				"default-src": ["none"],
				"script-src": ["self"],
				"style-src": ["self"],
				// The style attribute of SvelteKit's element for screen readers.
				"style-src-attr": [
					"unsafe-hashes",
					"sha256-S8qMpvofolR8Mpjy4kQvEm7m1q8clzU4dfDH0AmvZjo=",
				],
				// noVNC loads the JPEG parts of a screen as data: URLs.
				"img-src": ["self", "data:"],
				"font-src": ["self"],
				"connect-src": [
					"self",
					...origin(env.PUBLIC_NATS_WS_URL),
					...origin(env.PUBLIC_OTEL_EXPORTER_OTLP_ENDPOINT),
				],
				"base-uri": ["none"],
				"form-action": ["none"],
			},
		},
	};
}
