<script lang="ts">
import { brand } from "#brand";
import { getSession, isAuthenticated } from "#lib/auth/auth.svelte.ts";
import { keepAlive } from "#lib/auth/keep-alive.ts";
import AppRail from "#lib/components/AppRail.svelte";
import PasswordGate from "#lib/components/PasswordGate.svelte";
import { renewSession, restoreSession } from "#lib/connection.ts";
import { goto } from "$app/navigation";
import { page } from "$app/state";
// Side-effect import: installs the reactive, no-reload locale override before
// any message is rendered.
import "#lib/i18n.svelte.ts";
import { getLocale, getTextDirection } from "#lib/paraglide/runtime.js";
import "../app.css";

let { children } = $props();

const authed = $derived(isAuthenticated());
const mustChangePassword = $derived(getSession()?.mustChangePassword ?? false);
const onLoginRoute = $derived(page.url.pathname === "/login");

// True until the boot-time session restore resolves, so the gate doesn't flash
// the login page before a valid HttpOnly cookie has had a chance to restore.
let booting = $state(true);

// There is no server to render the <html> shell in SPA mode, so keep the
// document language and text direction in sync with the active locale
// client-side. This also keeps RTL-ready and CJK layouts correct.
$effect(() => {
	const locale = getLocale();
	document.documentElement.lang = locale;
	document.documentElement.dir = getTextDirection(locale);
});

// Restore any existing session once on app load (cookie-authed), then connect.
$effect(() => {
	void restoreSession().finally(() => {
		booting = false;
	});
});

$effect(() => {
	if (authed) return keepAlive(renewSession);
});

// Auth gate (UX only — real protection is the API requiring a valid token):
// keep unauthenticated users on /login, signed-in users off it.
$effect(() => {
	if (booting) return;
	if (!authed && !onLoginRoute) {
		void goto("/login");
	} else if (authed && onLoginRoute) {
		void goto("/");
	}
});
</script>

<svelte:head>
	<link rel="icon" href={brand.favicon} />
</svelte:head>

{#if booting}
	<div class="grid h-screen w-screen place-items-center bg-surface"></div>
{:else if onLoginRoute}
	{@render children()}
{:else if mustChangePassword}
	<PasswordGate />
{:else if authed}
	<div class="flex h-dvh flex-col overflow-hidden lg:flex-row">
		<AppRail />
		<!-- `relative` keeps absolutely placed sr-only text inside the scroller. -->
		<main class="relative min-h-0 min-w-0 flex-1 overflow-y-auto">
			<div class="mx-auto max-w-[115rem] px-4 py-6 lg:px-10">
				{@render children()}
			</div>
		</main>
	</div>
{:else}
	<div class="grid h-screen w-screen place-items-center bg-surface"></div>
{/if}
