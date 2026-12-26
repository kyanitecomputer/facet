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

	for (const label of ["Dashboard", "System", "Settings"]) {
		await expect(page.getByRole("link", { name: label })).toBeVisible();
	}
	for (const label of ["Nodes", "Remote", "Monitoring", "Logs"]) {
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
	await page.getByRole("link", { name: "System" }).click();
	await expect(page).toHaveURL(/\/nodes\/mj11-bmc$/);
	await expect(page.getByRole("link", { name: "System" })).toHaveAttribute(
		"aria-current",
		"page",
	);
	await expect(page.getByText("Back to nodes")).toHaveCount(0);

	await expect(page.getByText("MJ11-EC1")).toBeVisible();
	await expect(page.getByText("Gigabyte")).toBeVisible();

	// The state is queried on load, before any action.
	const power = page.locator("section", { hasText: "Power" });
	await expect(power.getByText("On", { exact: true })).toBeVisible();

	// Asking starts at the safe choice, and either answer returns the focus.
	const forceOff = power.getByRole("button", { name: "Force off" });
	await forceOff.click();
	await expect(power.getByRole("button", { name: "Cancel" })).toBeFocused();
	await page.keyboard.press("Escape");
	await expect(forceOff).toBeFocused();
	await expect(power.getByText("On", { exact: true })).toBeVisible();

	await forceOff.click();
	await power.getByRole("button", { name: "Confirm" }).click();
	await expect(power.getByText("Off", { exact: true })).toBeVisible();
	await expect(forceOff).toBeFocused();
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

	await page.getByRole("link", { name: "Dashboard" }).click();
	await page.getByRole("link", { name: "Settings" }).click();
	await expect(page.getByLabel("Hostname")).toHaveValue("bmc-lab");
});

test("an edited setting is marked unsaved until it is discarded", async ({
	page,
}) => {
	await signIn(page);
	await page.getByRole("link", { name: "Settings" }).click();

	const hostname = page.getByLabel("Hostname");
	await expect(hostname).toHaveValue("mj11-bmc");
	const form = page.locator("form", { has: hostname });
	await expect(form.getByRole("button", { name: "Save" })).toBeDisabled();

	await hostname.fill("bmc-lab");
	await expect(form.getByRole("status")).toContainText(
		"Unsaved changes Hostname",
	);
	const discard = form.getByRole("button", { name: "Discard" });
	await discard.click();
	await expect(hostname).toHaveValue("mj11-bmc");
	await expect(form.getByRole("status")).toContainText("No unsaved changes");
	// Tab goes on from Discard, although it has just disabled itself.
	await page.keyboard.press("Tab");
	await expect(form.getByRole("button", { name: "Save" })).toBeFocused();
});

test("leaving with unsaved settings asks first", async ({ page }) => {
	await signIn(page);
	await page.getByRole("link", { name: "Settings" }).click();
	const hostname = page.getByLabel("Hostname");
	await expect(hostname).toHaveValue("mj11-bmc");
	await hostname.fill("bmc-lab");

	const dashboard = page.getByRole("link", { name: "Dashboard" });
	const dialog = page.getByRole("alertdialog", { name: "Unsaved changes" });
	const stay = dialog.getByRole("button", { name: "Stay" });
	await dashboard.click();
	await expect(stay).toBeFocused();
	await page.keyboard.press("Enter");
	await expect(dialog).toBeHidden();
	await expect(dashboard).toBeFocused();
	await expect(page).toHaveURL(/\/settings$/);

	await page.goBack();
	await expect(stay).toBeFocused();
	await page.keyboard.press("Escape");
	await expect(dialog).toBeHidden();
	await expect(page).toHaveURL(/\/settings$/);
	await expect(hostname).toHaveValue("bmc-lab");

	// Links to a section of the same page do not leave it.
	await page.getByRole("link", { name: "Network" }).click();
	await expect(page).toHaveURL(/#network$/);
	await expect(dialog).toBeHidden();

	await dashboard.click();
	await dialog.getByRole("button", { name: "Leave and discard" }).click();
	await expect(page).toHaveURL(/\/$/);
	await page.getByRole("link", { name: "Settings" }).click();
	await expect(hostname).toHaveValue("mj11-bmc");
});

test("the back button leaves once the changes are discarded", async ({
	page,
}) => {
	await signIn(page);
	await page.getByRole("link", { name: "System" }).click();
	await page.getByRole("link", { name: "Settings" }).click();
	await page.getByLabel("Hostname").fill("bmc-lab");

	await page.goBack();
	await page.getByRole("button", { name: "Leave and discard" }).click();
	await expect(page).toHaveURL(/\/nodes\/mj11-bmc$/);
	await page.goForward();
	await expect(page.getByLabel("Hostname")).toHaveValue("mj11-bmc");
});

test("signing out with unsaved settings asks first", async ({ page }) => {
	await signIn(page);
	await page.getByRole("link", { name: "Settings" }).click();
	const hostname = page.getByLabel("Hostname");
	await hostname.fill("bmc-lab");

	const signOut = page.getByRole("button", { name: "Sign out" });
	await signOut.click();
	await page.getByRole("button", { name: "Stay" }).click();
	await expect(signOut).toBeFocused();
	await expect(hostname).toHaveValue("bmc-lab");

	await signOut.click();
	await page.getByRole("button", { name: "Leave and discard" }).click();
	await expect(page).toHaveURL(/\/login$/);
	await expect(page.getByLabel("Password")).toBeVisible();
});

test("signing out without unsaved settings does not ask", async ({ page }) => {
	await signIn(page);
	await page.getByRole("link", { name: "Settings" }).click();
	await expect(page.getByLabel("Hostname")).toHaveValue("mj11-bmc");
	await page.getByRole("button", { name: "Sign out" }).click();
	await expect(page).toHaveURL(/\/login$/);
});

test("the browser asks before a reload drops unsaved settings", async ({
	page,
}) => {
	await signIn(page);
	await page.getByRole("link", { name: "Settings" }).click();
	const hostname = page.getByLabel("Hostname");
	const asked: string[] = [];
	page.on("dialog", (dialog) => {
		asked.push(dialog.type());
		void dialog.accept();
	});

	await expect(hostname).toHaveValue("mj11-bmc");
	await page.reload();
	await expect(hostname).toHaveValue("mj11-bmc");
	expect(asked).toEqual([]);

	await hostname.fill("bmc-lab");
	await page.reload();
	await expect(hostname).toHaveValue("mj11-bmc");
	expect(asked).toEqual(["beforeunload"]);
});

test("the colour scheme can follow the system again", async ({ page }) => {
	const html = page.locator("html");
	await page.emulateMedia({ colorScheme: "light" });
	await signIn(page);
	await page.getByRole("button", { name: "Switch to dark theme" }).click();
	await page.getByRole("link", { name: "Settings" }).click();
	const scheme = page.getByLabel("Color scheme");
	await expect(scheme).toHaveValue("dark");

	await scheme.selectOption("System");
	await expect(html).toHaveAttribute("data-theme", "light");
	await page.reload();
	await expect(scheme).toHaveValue("system");
	await page.emulateMedia({ colorScheme: "dark" });
	await expect(html).toHaveAttribute("data-theme", "dark");

	await scheme.selectOption("Light");
	await page.reload();
	await expect(scheme).toHaveValue("light");
	await expect(html).toHaveAttribute("data-theme", "light");
});

test("the node list leads to the only device", async ({ page }) => {
	await signIn(page);
	await page.goto("/nodes");
	await expect(page).toHaveURL(/\/nodes\/mj11-bmc$/);
});

test("on a phone the navigation is a menu", async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await signIn(page);

	const menu = page.getByRole("button", { name: "Menu" });
	const settings = page.getByRole("link", { name: "Settings" });
	await expect(menu).toHaveAttribute("aria-expanded", "false");
	await expect(settings).toBeHidden();

	await menu.press("Enter");
	await expect(menu).toHaveAttribute("aria-expanded", "true");
	await page.keyboard.press("Tab");
	await expect(page.getByRole("link", { name: "Dashboard" })).toBeFocused();
	await page.keyboard.press("Escape");
	await expect(menu).toBeFocused();
	await expect(settings).toBeHidden();

	await menu.click();
	await settings.click();
	await expect(page).toHaveURL(/\/settings$/);
	await expect(settings).toBeHidden();
});

test("on a phone only the content scrolls, not the page", async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await signIn(page);
	await page.getByRole("button", { name: "Menu" }).click();
	await page.getByRole("link", { name: "Settings" }).click();
	await expect(page.getByLabel("Hostname")).toHaveValue("mj11-bmc");

	const overflow = await page.evaluate(() => {
		const { scrollWidth, scrollHeight } = document.documentElement;
		return [scrollWidth - innerWidth, scrollHeight - innerHeight];
	});
	expect(overflow).toEqual([0, 0]);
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

test("unsaved settings do not hold back an ended session", async ({
	page,
	context,
}) => {
	await signIn(page);
	await page.getByRole("link", { name: "Settings" }).click();
	const hostname = page.getByLabel("Hostname");
	await hostname.fill("bmc-lab");
	await context.clearCookies();
	await page
		.locator("form", { has: hostname })
		.getByRole("button", { name: "Save" })
		.click();
	await expect(page).toHaveURL(/\/login$/);
	await expect(page.getByLabel("Password")).toBeVisible();
});

async function signInAsNew(page: Page): Promise<void> {
	await page.goto("/login");
	await page.getByLabel("Username").fill("new");
	await page.getByLabel("Password").fill("new");
	await page.getByRole("button", { name: "Sign in" }).click();
	await expect(
		page.getByRole("heading", { name: "Change your password" }),
	).toBeVisible();
}

test("a password that somebody else set is changed before anything else", async ({
	page,
}) => {
	await signInAsNew(page);
	// No other page is offered, by URL neither, and a reload does not help.
	await page.goto("/settings");
	await expect(
		page.getByRole("heading", { name: "Change your password" }),
	).toBeVisible();
	await expect(page.getByRole("link")).toHaveCount(0);

	const current = page.getByLabel("Current password");
	const next = page.getByLabel("New password", { exact: true });
	const repeated = page.getByLabel("Repeat new password");
	const submit = page.getByRole("button", { name: "Change password" });

	await current.fill("wrong");
	await next.fill("a longer secret");
	await repeated.fill("a longer secrets");
	await submit.click();
	await expect(page.getByRole("alert")).toContainText("not the same");
	await repeated.fill("a longer secret");
	await submit.click();
	await expect(page.getByRole("alert")).toContainText(
		"The current password is wrong.",
	);

	// The page asked for goes on where it was.
	await current.fill("new");
	await submit.click();
	await expect(page.getByLabel("Hostname")).toHaveValue("mj11-bmc");
});

test("who does not want to change the password can sign out", async ({
	page,
}) => {
	await signInAsNew(page);
	await page.getByRole("button", { name: "Sign out" }).click();
	await expect(page).toHaveURL(/\/login$/);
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
			await page.emulateMedia({ colorScheme: theme });
			await signIn(page);
			await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
			const shot = (name: string) =>
				page.screenshot({ path: `${shotDir}/${name}-${theme}.png` });

			await expect(page.getByText("1d 2h")).toBeVisible();
			await shot("dashboard");

			await page.getByRole("link", { name: "System" }).click();
			const power = page.locator("section", { hasText: "Power" });
			await expect(power.getByText("On", { exact: true })).toBeVisible();
			await shot("node-detail");

			await page.getByRole("link", { name: "Settings" }).click();
			await expect(page.getByLabel("Hostname")).toHaveValue("mj11-bmc");
			await shot("settings");
		});

		for (const language of ["en", "de"]) {
			test(`password change (${theme}, ${language})`, async ({ page }) => {
				await page.emulateMedia({ colorScheme: theme });
				await signInAsNew(page);
				await page.locator("#current-password").fill("wrong");
				await page.locator("#new-password").fill("a longer secret");
				await page.locator("#repeated-password").fill("a longer secret");
				await page.locator("button[type=submit]").click();
				await expect(page.getByRole("alert")).toBeVisible();
				await page.getByLabel("Language").selectOption(language);
				await page.screenshot({
					path: `${shotDir}/password-${theme}-${language}.png`,
				});
			});
		}
	}
});
