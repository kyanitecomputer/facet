// SPDX-License-Identifier: Apache-2.0 OR MIT
// Copyright (c) The Kyanite Authors

// Serves static SPA builds for the e2e run:
//   node scripts/serve-spa.ts 4173=build-e2e/fabric 4174=build-e2e/embedded
// One server per `port=dir`; unknown paths fall back to the dir's index.html.

import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize, resolve } from "node:path";

const types: Record<string, string> = {
	".html": "text/html; charset=utf-8",
	".js": "text/javascript; charset=utf-8",
	".css": "text/css; charset=utf-8",
	".json": "application/json",
	".svg": "image/svg+xml",
	".png": "image/png",
	".woff2": "font/woff2",
	".txt": "text/plain; charset=utf-8",
};

function serve(port: number, dir: string): void {
	const root = resolve(dir);
	createServer((req, res) => {
		const path = normalize(
			decodeURIComponent(new URL(req.url ?? "/", "http://x").pathname),
		);
		let file = join(root, path);
		if (
			!file.startsWith(root) ||
			!existsSync(file) ||
			statSync(file).isDirectory()
		) {
			file = join(root, "index.html");
		}
		res.writeHead(200, {
			"content-type": types[extname(file)] ?? "application/octet-stream",
		});
		createReadStream(file).pipe(res);
	}).listen(port, "127.0.0.1", () => console.log(`${dir} on :${port}`));
}

for (const arg of process.argv.slice(2)) {
	const [port, dir] = arg.split("=");
	serve(Number(port), dir);
}
