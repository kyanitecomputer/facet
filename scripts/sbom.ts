// SPDX-License-Identifier: Apache-2.0 OR MIT
// Copyright (c) The Kyanite Authors

// Writes SPDX 2.3 SBOMs of facet from pnpm-lock.yaml:
//
//   node scripts/sbom.ts <out-dir>
//
// facet-lock.spdx.json lists every package the lockfile resolves (build and
// test tools included); facet-bundled.spdx.json only those whose code is in
// the client bundle, from the list the build writes (scripts/bundled-packages.ts),
// so run it after `pnpm build`. Checksums are the lockfile integrity hashes,
// licenses come from the installed package.json files. The bundled fonts and
// the commit of the schema checkout are added to both. The same commit always
// gives the same files.

import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
	existsSync,
	mkdirSync,
	readdirSync,
	readFileSync,
	writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { BUNDLED_PACKAGES_FILE } from "./bundled-packages.ts";

interface Pkg {
	name: string;
	version: string;
	integrity?: string;
	tarball?: string;
}

interface SpdxPackage {
	SPDXID: string;
	name: string;
	versionInfo: string;
	downloadLocation: string;
	filesAnalyzed: false;
	checksums?: { algorithm: string; checksumValue: string }[];
	licenseConcluded: string;
	licenseDeclared: string;
	copyrightText: string;
	externalRefs?: {
		referenceCategory: string;
		referenceType: string;
		referenceLocator: string;
	}[];
}

const outDir = process.argv[2] ?? "sbom";
const lock = readFileSync("pnpm-lock.yaml", "utf8");
const project = JSON.parse(readFileSync("package.json", "utf8")) as {
	name: string;
	version: string;
	license?: string;
};

function lockPackages(): Pkg[] {
	const section = lock.slice(
		lock.indexOf("\npackages:\n"),
		lock.indexOf("\nsnapshots:\n"),
	);
	const pkgs: Pkg[] = [];
	const entry =
		/^ {2}'?((?:@[^@/\s]+\/)?[^@\s']+)@([^':\s]+)'?:\n((?: {4}.*\n?)*)/gm;
	for (const m of section.matchAll(entry)) {
		const body = m[3];
		pkgs.push({
			name: m[1],
			version: m[2],
			integrity: /integrity: (sha\d+-[A-Za-z0-9+/=]+)/.exec(body)?.[1],
			tarball: /tarball: ([^,}\s]+)/.exec(body)?.[1],
		});
	}
	return pkgs;
}

const STORE = "node_modules/.pnpm";
const storeDirs = existsSync(STORE) ? readdirSync(STORE) : [];

// A store directory is <name>@<version>, plus _<peers> when peers differ.
function storeDir(p: Pkg): string | undefined {
	const base = `${p.name.replace("/", "+")}@${p.version}`;
	return storeDirs.find((d) => d === base || d.startsWith(`${base}_`));
}

function license(p: Pkg): string {
	const dir = storeDir(p);
	if (!dir) return "NOASSERTION";
	const manifest = join(STORE, dir, "node_modules", p.name, "package.json");
	if (!existsSync(manifest)) return "NOASSERTION";
	const m = JSON.parse(readFileSync(manifest, "utf8")) as {
		license?: string | { type?: string };
	};
	const l = typeof m.license === "string" ? m.license : m.license?.type;
	// SPDX expressions only; free text such as "SEE LICENSE IN" is no assertion.
	return l && /^[A-Za-z0-9.+\-() ]+$/.test(l) ? l : "NOASSERTION";
}

function spdxId(p: Pkg): string {
	const h = createHash("sha256").update(`${p.name}@${p.version}`).digest("hex");
	return `SPDXRef-Package-npm-${p.name.replace(/[^A-Za-z0-9.-]/g, "-")}-${h.slice(0, 12)}`;
}

function purl(p: Pkg): string {
	const [scope, name] = p.name.startsWith("@")
		? p.name.split("/")
		: [undefined, p.name];
	const path = scope ? `${encodeURIComponent(scope)}/${name}` : name;
	return `pkg:npm/${path}@${encodeURIComponent(p.version)}`;
}

function git(...args: string[]): string {
	return execFileSync("git", args, { encoding: "utf8" }).trim();
}

/** The schema package, which package.json takes from the checkout next to ours. */
function schemaPackage(): SpdxPackage {
	const commit = git("-C", "../schema", "rev-parse", "HEAD");
	return {
		SPDXID: "SPDXRef-Package-kyanite-schema",
		name: "@kyanite/schema",
		versionInfo: commit,
		downloadLocation: `git+https://github.com/kyanitecomputer/schema.git@${commit}#gen/ts`,
		filesAnalyzed: false,
		licenseConcluded: "NOASSERTION",
		licenseDeclared: "Apache-2.0 OR MIT",
		copyrightText: "NOASSERTION",
	};
}

/** A font served from static/fonts, which no package manager knows about. */
function font(name: string, version: string, home: string): SpdxPackage {
	const file = `${name.toLowerCase().replaceAll(" ", "-")}-latin-variable.woff2`;
	return {
		SPDXID: `SPDXRef-Package-font-${name.replaceAll(" ", "-")}`,
		name,
		versionInfo: version,
		downloadLocation: home,
		filesAnalyzed: false,
		checksums: [
			{
				algorithm: "SHA256",
				checksumValue: createHash("sha256")
					.update(readFileSync(join("static/fonts", file)))
					.digest("hex"),
			},
		],
		licenseConcluded: "NOASSERTION",
		licenseDeclared: "OFL-1.1",
		copyrightText: "NOASSERTION",
	};
}

function document(kind: string, pkgs: Pkg[]) {
	const root = "SPDXRef-Package-facet";
	const packages: SpdxPackage[] = pkgs
		.filter((p) => !p.version.startsWith("file:"))
		.map((p) => {
			const checksums = p.integrity
				? [
						{
							algorithm: p.integrity.split("-")[0].toUpperCase(),
							checksumValue: Buffer.from(
								p.integrity.slice(p.integrity.indexOf("-") + 1),
								"base64",
							).toString("hex"),
						},
					]
				: [];
			const scoped = p.name.split("/").pop();
			return {
				SPDXID: spdxId(p),
				name: p.name,
				versionInfo: p.version,
				downloadLocation:
					p.tarball ??
					`https://registry.npmjs.org/${p.name}/-/${scoped}-${p.version}.tgz`,
				filesAnalyzed: false,
				checksums,
				licenseConcluded: "NOASSERTION",
				licenseDeclared: license(p),
				copyrightText: "NOASSERTION",
				externalRefs: [
					{
						referenceCategory: "PACKAGE-MANAGER",
						referenceType: "purl",
						referenceLocator: purl(p),
					},
				],
			};
		});
	packages.push(...others);
	// Names the content, so equal documents share a namespace and others do not.
	const digest = createHash("sha256")
		.update(JSON.stringify([project, commit, packages]))
		.digest("hex");
	return {
		spdxVersion: "SPDX-2.3",
		dataLicense: "CC0-1.0",
		SPDXID: "SPDXRef-DOCUMENT",
		name: `facet-${kind}`,
		documentNamespace: `https://github.com/kyanitecomputer/facet/sbom/${kind}-${digest.slice(0, 32)}`,
		creationInfo: {
			created: commit.time,
			creators: ["Tool: facet scripts/sbom.ts"],
		},
		packages: [
			{
				SPDXID: root,
				name: project.name,
				versionInfo: project.version,
				downloadLocation: "https://github.com/kyanitecomputer/facet",
				filesAnalyzed: false,
				licenseConcluded: "NOASSERTION",
				licenseDeclared: project.license ?? "NOASSERTION",
				copyrightText: "NOASSERTION",
			},
			...packages,
		],
		relationships: [
			{
				spdxElementId: "SPDXRef-DOCUMENT",
				relationshipType: "DESCRIBES",
				relatedSpdxElement: root,
			},
			...packages.map((p) => ({
				spdxElementId: root,
				relationshipType: "CONTAINS",
				relatedSpdxElement: p.SPDXID,
			})),
		],
	};
}

const commit = {
	id: git("rev-parse", "HEAD"),
	time: new Date(git("log", "-1", "--format=%cI"))
		.toISOString()
		.replace(".000Z", "Z"),
};
const others = [
	schemaPackage(),
	font("Inter", "4.001", "https://github.com/rsms/inter"),
	font("JetBrains Mono", "2.211", "https://github.com/JetBrains/JetBrainsMono"),
];
const all = lockPackages();
if (all.length === 0) throw new Error("no packages found in pnpm-lock.yaml");
const bundled = new Set<string>(
	JSON.parse(readFileSync(BUNDLED_PACKAGES_FILE, "utf8")) as string[],
);
const shipped = all.filter((p) => bundled.has(`${p.name}@${p.version}`));
const known = new Set(all.map((p) => `${p.name}@${p.version}`));
const missing = [...bundled].filter(
	(b) => !known.has(b) && !b.includes("@file+"),
);
if (missing.length > 0) {
	throw new Error(`bundled but not in the lockfile: ${missing.join(", ")}`);
}

mkdirSync(outDir, { recursive: true });
for (const [kind, pkgs] of [
	["lock", all],
	["bundled", shipped],
] as const) {
	const file = join(outDir, `facet-${kind}.spdx.json`);
	writeFileSync(file, `${JSON.stringify(document(kind, pkgs), null, "\t")}\n`);
	console.log(`${file}: ${pkgs.length + others.length} packages`);
}
