<script lang="ts">
import { brand } from "#brand";
import {
	type AuthError,
	fetchLoginProviders,
	isLogoutUnconfirmed,
	isSessionExpired,
} from "#lib/auth/auth.svelte.ts";
import AuthShell from "#lib/components/AuthShell.svelte";
import Notice from "#lib/components/Notice.svelte";
import { Button } from "#lib/components/ui/index.ts";
import { signIn } from "#lib/connection.ts";
import { m } from "#lib/paraglide/messages.js";
import { PUBLIC_USE_MOCK } from "$app/env/public";
import { goto } from "$app/navigation";

let username = $state("");
let password = $state("");
let error = $state<string | null>(null);
let submitting = $state(false);
let providers = $state<string[]>([]);

$effect(() => {
	void fetchLoginProviders().then((names) => {
		providers = names;
	});
});

const loginErrors: Record<AuthError, () => string> = {
	invalid_credentials: m.login_error,
	throttled: m.login_throttled,
	auth_unavailable: m.login_unavailable,
};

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

	error = loginErrors[result.error]();
	submitting = false;
}
</script>

<AuthShell
	title={m.login_title()}
	headline={m.login_welcome()}
	intro={m.login_subtitle({ vendor: brand.vendor })}
>
	{#if isSessionExpired()}
		<Notice tone="warn" headline={m.login_session_expired()} class="mt-4" role="status" />
	{:else if isLogoutUnconfirmed()}
		<Notice tone="warn" headline={m.login_logout_unconfirmed()} class="mt-4" role="status" />
	{/if}

	<form class="mt-6 flex flex-col gap-4" {onsubmit}>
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
				class="field"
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
				class="field"
			/>
		</div>

		{#if error}
			<Notice tone="error" headline={error} role="alert" />
		{/if}

		<Button type="submit" disabled={submitting}>
			{m.login_submit()}
		</Button>
	</form>

	{#if providers.length > 0}
		<div class="my-6 flex items-center gap-3 text-xs text-foreground-muted">
			<span class="h-px flex-1 bg-border"></span>
			{m.login_sso_divider()}
			<span class="h-px flex-1 bg-border"></span>
		</div>

		<div class="flex flex-col gap-2">
			{#each providers as name}
				<!-- The backend redirects to the provider, so leave the SPA. -->
				<Button
					variant="outline"
					href="/api/auth/oidc/{encodeURIComponent(name)}"
					data-sveltekit-reload
				>
					<span class="truncate">{m.login_sso_provider({ name })}</span>
				</Button>
			{/each}
		</div>
	{/if}

	{#if PUBLIC_USE_MOCK}
		<p class="mt-6 text-center text-xs text-foreground-muted">{m.login_hint()}</p>
	{/if}
</AuthShell>
