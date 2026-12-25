// SPDX-License-Identifier: Apache-2.0 OR MIT
// Copyright (c) The Kyanite Authors

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

/** Where the texts are in a build, linked from the settings page. */
export const LICENSES_FILE = "licenses.txt";

const STORE = "node_modules/.pnpm";

// Licenses that allow shipping the code in a device. Another one needs a look
// at what it asks for before it is added here.
const ALLOWED = new Set([
	"(Apache-2.0 AND BSD-3-Clause)",
	"Apache-2.0",
	"Apache-2.0 OR MIT",
	"BSD-3-Clause",
	"ISC",
	"MIT",
	"MPL-2.0",
]);

// Texts that are not in a license file at the top of the package. A source file
// stands for the comment it begins with.
const MORE_TEXTS: Record<string, string[]> = {
	"@bufbuild/protobuf": ["dist/esm/wire/varint.js"],
	"@novnc/novnc": [
		"docs/LICENSE.MPL-2.0",
		"vendor/pako/LICENSE",
		"core/crypto/des.js",
	],
};

interface Manifest {
	license?: string;
}

/** The comment that a source file begins with. */
function firstComment(source: string): string {
	const comment = /^\s*(?:\/\*[\s\S]*?\*\/|(?:\/\/.*\n)+)/.exec(source)?.[0];
	if (!comment) throw new Error("no comment at the start of the file");
	return comment.replace(/^\s*(?:\/\*+|\*\/|\*|\/\/) ?/gm, "");
}

function packageTexts(id: string): string {
	const at = id.lastIndexOf("@");
	const name = id.slice(0, at);
	const version = id.slice(at + 1);
	const entry = `${name.replace("/", "+")}@${version}`;
	const store = readdirSync(STORE).find(
		(dir) => dir === entry || dir.startsWith(`${entry}_`),
	);
	if (!store) throw new Error(`${id} is bundled but not installed`);
	const root = join(STORE, store, "node_modules", name);

	const { license } = JSON.parse(
		readFileSync(join(root, "package.json"), "utf8"),
	) as Manifest;
	if (!license || !ALLOWED.has(license)) {
		throw new Error(`${id}: license ${license} is not in scripts/licenses.ts`);
	}

	const texts = readdirSync(root)
		.filter((file) => /^(?:licen[cs]e|copying|notice)/i.test(file))
		.sort()
		.map((file) => readFileSync(join(root, file), "utf8"));
	if (texts.length === 0) {
		if (!license.includes("Apache-2.0")) {
			throw new Error(`${id} has no license file`);
		}
		texts.push("The Apache License 2.0, at the end of this file.");
	}
	for (const file of MORE_TEXTS[name] ?? []) {
		const text = readFileSync(join(root, file), "utf8");
		texts.push(file.endsWith(".js") ? firstComment(text) : text);
	}
	const source = `Source: https://www.npmjs.com/package/${name}/v/${version}`;
	return [`${name} ${version}`, `License: ${license}`, source, ...texts]
		.map((text) => text.trim())
		.join("\n\n");
}

/** The license texts of the packages (name@version) whose code a build ships. */
export function licenseTexts(packages: string[]): string {
	return `${[
		`This interface contains the software below. Its own code is under Apache-2.0 OR MIT,
as is the Kyanite schema package. The licenses of its fonts, Inter and JetBrains
Mono, are in /fonts/LICENSE-Inter.txt and /fonts/LICENSE-JetBrainsMono.txt.`,
		...packages.filter((id) => !id.includes("@file+")).map(packageTexts),
		readFileSync("LICENSE-MIT", "utf8").trim(),
		readFileSync("LICENSE-APACHE", "utf8").trim(),
	].join(`\n\n${"=".repeat(78)}\n\n`)}\n`;
}
