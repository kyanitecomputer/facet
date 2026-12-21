<script lang="ts">
import {
	isLogoutUnconfirmed,
	isSessionExpired,
} from "#lib/auth/auth.svelte.ts";
import { brand } from "#lib/brand.ts";
import LanguageSwitcher from "#lib/components/LanguageSwitcher.svelte";
import LoginArt from "#lib/components/LoginArt.svelte";
import ThemeToggle from "#lib/components/ThemeToggle.svelte";
import { Button } from "#lib/components/ui/index.ts";
import WorkosMark from "#lib/components/WorkosMark.svelte";
import { signIn } from "#lib/connection.ts";
import { m } from "#lib/paraglide/messages.js";
import { goto } from "$app/navigation";

let username = $state("");
let password = $state("");
let error = $state<string | null>(null);
let submitting = $state(false);

/**
 * Federated sign-in (Google / SAML SSO). The provider buttons are wired but
 * the control plane does not expose an OAuth/OIDC redirect endpoint yet, so
 * for now this surfaces an honest "not configured" message. When the backend
 * lands, this becomes the redirect kick-off (window.location = authorize URL).
 */
async function onSso(_provider: "google" | "saml") {
	error = m.login_sso_unavailable();
}

async function onsubmit(event: SubmitEvent) {
	event.preventDefault();
	submitting = true;
	error = null;

	// signIn bootstraps the auth client (idempotent), authenticates, and opens
	// the backend with the minted access token.
	const result = await signIn({ username, password });
	if (result.ok) {
		await goto("/");
		return;
	}

	error =
		result.error === "auth_unavailable"
			? m.login_unavailable()
			: m.login_error();
	submitting = false;
}
</script>

<svelte:head>
	<title>{m.app_name()} · {m.login_title()}</title>
</svelte:head>

<div class="grid min-h-screen lg:grid-cols-[minmax(0,32rem)_1fr]">
	<!-- Left: the sign-in form. Holds every auth option we support. -->
	<div class="relative flex flex-col justify-center px-6 py-12 sm:px-12 lg:px-16">
		<div class="absolute right-4 top-4 flex items-center gap-1">
			<LanguageSwitcher />
			<ThemeToggle />
		</div>

		<div class="mx-auto w-full max-w-sm">
			<div class="mb-8 flex items-center gap-2.5">
				<img src={brand.logo} alt="" class="h-9 w-auto" />
				<span class="text-lg font-semibold">{brand.name}</span>
			</div>

			<h1 class="text-2xl font-semibold tracking-tight">{m.login_welcome()}</h1>
			<p class="mt-1.5 text-sm text-foreground-muted">{m.login_subtitle()}</p>

			{#if isSessionExpired()}
				<p class="mt-4 rounded-md border border-warn/40 bg-warn/5 px-3 py-2 text-sm" role="status">
					{m.login_session_expired()}
				</p>
			{:else if isLogoutUnconfirmed()}
				<p class="mt-4 rounded-md border border-warn/40 bg-warn/5 px-3 py-2 text-sm" role="status">
					{m.login_logout_unconfirmed()}
				</p>
			{/if}

			<form class="mt-8 flex flex-col gap-4" {onsubmit}>
				<div class="flex flex-col gap-1.5">
					<label for="username" class="text-sm font-medium">
						{m.login_username()}
					</label>
					<input
						id="username"
						name="username"
						autocomplete="username"
						required
						bind:value={username}
						class="rounded-md border border-border bg-surface px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
					/>
				</div>

				<div class="flex flex-col gap-1.5">
					<label for="password" class="text-sm font-medium">
						{m.login_password()}
					</label>
					<input
						id="password"
						name="password"
						type="password"
						autocomplete="current-password"
						required
						bind:value={password}
						class="rounded-md border border-border bg-surface px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
					/>
				</div>

				{#if error}
					<p class="text-sm text-error" role="alert">{error}</p>
				{/if}

				<Button type="submit" disabled={submitting}>
					{m.login_submit()}
				</Button>
			</form>

			<div class="my-6 flex items-center gap-3 text-xs text-foreground-muted">
				<span class="h-px flex-1 bg-border"></span>
				{m.login_sso_divider()}
				<span class="h-px flex-1 bg-border"></span>
			</div>

			<div class="flex flex-col gap-2">
				<Button variant="outline" onclick={() => onSso("google")}>
					<svg class="size-4" viewBox="0 0 24 24" aria-hidden="true">
						<path fill="#4285F4" d="M23.06 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h6.2a5.3 5.3 0 0 1-2.3 3.48v2.89h3.72c2.18-2 3.44-4.96 3.44-8.38Z"/>
						<path fill="#34A853" d="M12 24c3.1 0 5.7-1.03 7.6-2.78l-3.72-2.89c-1.03.69-2.35 1.1-3.88 1.1-2.98 0-5.5-2.01-6.4-4.72H1.76v2.98A11.99 11.99 0 0 0 12 24Z"/>
						<path fill="#FBBC05" d="M5.6 14.71a7.2 7.2 0 0 1 0-4.42V7.31H1.76a12 12 0 0 0 0 10.38l3.84-2.98Z"/>
						<path fill="#EA4335" d="M12 4.75c1.68 0 3.2.58 4.39 1.72l3.29-3.29C17.7 1.2 15.1 0 12 0A11.99 11.99 0 0 0 1.76 6.31l3.84 2.98C6.5 6.76 9.02 4.75 12 4.75Z"/>
					</svg>
					{m.login_sso_google()}
				</Button>
				<Button variant="outline" onclick={() => onSso("saml")}>
					<WorkosMark class="size-4" />
					{m.login_sso_saml()}
				</Button>
			</div>

			<p class="mt-6 text-center text-xs text-foreground-muted">{m.login_hint()}</p>
		</div>
	</div>

	<!-- Right: decorative animated scene (placeholder until three.js lands). -->
	<LoginArt class="hidden lg:block" />
</div>
