import { resolve } from "node:path";
import { defineConfig } from "@playwright/test";

const fabricBuild =
	"FACET_BUILD_DIR=build-e2e/fabric FACET_BUNDLED_PACKAGES_FILE=build-e2e/fabric-bundled.json PUBLIC_USE_MOCK=true npm run build";
// A Cairn build is embedded: one node, data over ConnectRPC, no NATS.
const embeddedBuild =
	"FACET_BUILD_DIR=build-e2e/embedded FACET_BUNDLED_PACKAGES_FILE=build-e2e/embedded-bundled.json PUBLIC_USE_MOCK=true PUBLIC_BOARD_TARGET=cairn npm run build";
// The same build for another vendor (e2e/example-brand).
const brandBuild = `FACET_BRAND=${resolve("e2e/example-brand")} ${embeddedBuild.replaceAll("e2e/embedded", "e2e/brand")}`;

export default defineConfig({
	testDir: "e2e",
	testMatch: "**/*.e2e.{ts,js}",
	projects: [
		{
			// Mock NATS fabric (rack-mixed scenario).
			name: "fabric",
			testMatch: "**/home.e2e.ts",
			use: { baseURL: "http://localhost:4173" },
		},
		{
			// Embedded single node (a BMC) over ConnectRPC, no NATS.
			name: "single-node",
			testMatch: ["**/single-node.e2e.ts", "**/device-bundle.e2e.ts"],
			use: { baseURL: "http://localhost:4174" },
		},
		{
			// The embedded build with another brand.
			name: "brand",
			testMatch: "**/brand.e2e.ts",
			use: { baseURL: "http://localhost:4175" },
		},
	],
	webServer: {
		// The bundles are built against the in-process mock, one after the other
		// (they share .svelte-kit), then served side by side.
		command: `${fabricBuild} && ${embeddedBuild} && ${brandBuild} && node scripts/serve-spa.ts 4173=build-e2e/fabric 4174=build-e2e/embedded 4175=build-e2e/brand`,
		port: 4173,
		reuseExistingServer: !process.env.CI,
		timeout: 180_000,
	},
});
