import { defineConfig } from "@playwright/test";

const fabricBuild =
	"FACET_BUILD_DIR=build-e2e/fabric FACET_BUNDLED_PACKAGES_FILE=build-e2e/fabric-bundled.json PUBLIC_USE_MOCK=true npm run build";
// A Cairn build is embedded: one node, data over ConnectRPC, no NATS.
const embeddedBuild =
	"FACET_BUILD_DIR=build-e2e/embedded FACET_BUNDLED_PACKAGES_FILE=build-e2e/embedded-bundled.json PUBLIC_USE_MOCK=true PUBLIC_BOARD_TARGET=cairn npm run build";

export default defineConfig({
	testDir: "e2e",
	testMatch: "**/*.e2e.{ts,js}",
	projects: [
		{
			// Mock NATS fabric (rack-mixed scenario).
			name: "fabric",
			testIgnore: "**/single-node.e2e.ts",
			use: { baseURL: "http://localhost:4173" },
		},
		{
			// Embedded single node (a BMC) over ConnectRPC, no NATS.
			name: "single-node",
			testMatch: "**/single-node.e2e.ts",
			use: { baseURL: "http://localhost:4174" },
		},
	],
	webServer: {
		// Both bundles are built against the in-process mock, one after the other
		// (they share .svelte-kit), then served side by side.
		command: `${fabricBuild} && ${embeddedBuild} && node scripts/serve-spa.ts 4173=build-e2e/fabric 4174=build-e2e/embedded`,
		port: 4173,
		reuseExistingServer: !process.env.CI,
		timeout: 180_000,
	},
});
