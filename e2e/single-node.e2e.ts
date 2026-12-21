import { expect, type Page, test } from "@playwright/test";

// This project's build is a Cairn (embedded) build against the in-process mock:
// the device is the only node (mj11-bmc), request/reply goes over ConnectRPC
// and there is no NATS, so telemetry, serial and KVM are not offered.
async function signIn(page: Page): Promise<void> {
	await page.goto("/login");
	await page.getByLabel("Username").fill("admin");
	await page.getByLabel("Password").fill("admin");
	await page.getByRole("button", { name: "Sign in" }).click();
	await expect(
		page.getByRole("heading", { name: "Device overview" }),
	).toBeVisible();
}

test("the dashboard is the device overview of the one node", async ({
	page,
}) => {
	await signIn(page);

	await expect(page.getByText("mj11-bmc").first()).toBeVisible();
	await expect(page.getByText("Online", { exact: true })).toBeVisible();
	// 93 784 s.
	await expect(page.getByText("1d 2h")).toBeVisible();
	// No monitoring metrics are advertised: nothing to pin and no chart.
	await expect(page.getByText("Favorites")).toHaveCount(0);
	await expect(page.locator("canvas")).toHaveCount(0);
});

test("the nav hides what the device does not support", async ({ page }) => {
	await signIn(page);

	for (const label of ["Dashboard", "Nodes", "Settings"]) {
		await expect(page.getByRole("link", { name: label })).toBeVisible();
	}
	for (const label of ["Remote", "Monitoring", "Logs"]) {
		await expect(page.getByRole("link", { name: label })).toHaveCount(0);
	}
});

test("a stream-backed page reached by URL says there is nothing to show", async ({
	page,
}) => {
	await signIn(page);

	await page.goto("/monitoring");
	await expect(
		page.getByText("No node advertises monitoring metrics."),
	).toBeVisible();

	await page.goto("/remote");
	await expect(
		page.getByText("No remote access is available for this node."),
	).toBeVisible();
});

test("the node page shows the device's identity and its current power state", async ({
	page,
}) => {
	await signIn(page);
	await page.getByRole("link", { name: "Nodes" }).click();
	await page.getByRole("link", { name: "mj11-bmc" }).click();
	await expect(page).toHaveURL(/\/nodes\/mj11-bmc$/);

	await expect(page.getByText("MJ11-EC1")).toBeVisible();
	await expect(page.getByText("Gigabyte")).toBeVisible();

	// The state is queried on load, before any action.
	const power = page.locator("section", { hasText: "Power" });
	await expect(power.getByText("On", { exact: true })).toBeVisible();

	await power.getByRole("button", { name: "Force off" }).click();
	await power.getByRole("button", { name: "Confirm" }).click();
	await expect(power.getByText("Off", { exact: true })).toBeVisible();
});

test("settings load and save over ConnectRPC", async ({ page }) => {
	await signIn(page);
	await page.getByRole("link", { name: "Settings" }).click();

	const hostname = page.getByLabel("Hostname");
	await expect(hostname).toHaveValue("mj11-bmc");
	await hostname.fill("bmc-lab");
	await page
		.locator("form", { has: hostname })
		.getByRole("button", { name: "Save" })
		.click();

	await page.getByRole("link", { name: "Nodes" }).click();
	await page.getByRole("link", { name: "Settings" }).click();
	await expect(page.getByLabel("Hostname")).toHaveValue("bmc-lab");
});

test("users can be created and removed", async ({ page }) => {
	await signIn(page);
	await page.getByRole("link", { name: "Settings" }).click();

	await expect(
		page.getByRole("cell", { name: "operator", exact: true }),
	).toBeVisible();
	const users = page.locator("section", { hasText: "Username" }).first();
	await users.getByLabel("Username").fill("lab");
	await users.getByLabel("Password").fill("correct horse battery");
	await users.getByRole("button", { name: "Create" }).click();

	const row = page.getByRole("row").filter({ hasText: "lab" });
	await expect(row).toBeVisible();
	await row.getByRole("button", { name: "Delete" }).click();
	await expect(page.getByRole("row").filter({ hasText: "lab" })).toHaveCount(0);
});

test("a lost session cookie returns to the login page with a notice", async ({
	page,
	context,
}) => {
	await signIn(page);

	// The backend stops accepting the cookie (idle timeout, restart, ...): the
	// next data call is rejected as unauthenticated.
	await context.clearCookies();
	await page.getByRole("link", { name: "Settings" }).click();

	await expect(page).toHaveURL(/\/login$/);
	await expect(
		page.getByText("Your session has ended. Sign in again."),
	).toBeVisible();

	// Signing in again clears the notice and works as before.
	await page.getByLabel("Username").fill("admin");
	await page.getByLabel("Password").fill("admin");
	await page.getByRole("button", { name: "Sign in" }).click();
	await expect(
		page.getByRole("heading", { name: "Device overview" }),
	).toBeVisible();
});

test("the German UI is complete on the single-node views", async ({ page }) => {
	await signIn(page);
	await page.getByLabel("Language").selectOption("de");

	await expect(
		page.getByRole("heading", { name: "Geräteübersicht" }),
	).toBeVisible();
	await expect(page.getByText("Betriebszeit")).toBeVisible();
});

// Screenshots of the single-node views for the PR (light and dark). Only runs
// when FACET_SCREENSHOT_DIR is set.
const shotDir = process.env.FACET_SCREENSHOT_DIR;

test.describe("screenshots", () => {
	test.skip(!shotDir, "set FACET_SCREENSHOT_DIR to capture");
	test.use({ viewport: { width: 1360, height: 820 } });

	for (const theme of ["dark", "light"] as const) {
		test(`single-node views (${theme})`, async ({ page }) => {
			await signIn(page);
			if (theme === "light") {
				await page
					.getByRole("button", { name: "Switch to light theme" })
					.click();
			}
			await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
			const shot = (name: string) =>
				page.screenshot({ path: `${shotDir}/${name}-${theme}.png` });

			await expect(page.getByText("1d 2h")).toBeVisible();
			await shot("dashboard");

			await page.getByRole("link", { name: "Nodes" }).click();
			await expect(page.getByRole("link", { name: "mj11-bmc" })).toBeVisible();
			await shot("nodes");

			await page.getByRole("link", { name: "mj11-bmc" }).click();
			const power = page.locator("section", { hasText: "Power" });
			await expect(power.getByText("On", { exact: true })).toBeVisible();
			await shot("node-detail");

			await page.getByRole("link", { name: "Settings" }).click();
			await expect(page.getByLabel("Hostname")).toHaveValue("mj11-bmc");
			await shot("settings");
		});
	}
});
