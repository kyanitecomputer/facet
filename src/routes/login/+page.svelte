<script lang="ts">
import { goto } from "$app/navigation";
import LanguageSwitcher from "$lib/components/LanguageSwitcher.svelte";
import LoginArt from "$lib/components/LoginArt.svelte";
import ThemeToggle from "$lib/components/ThemeToggle.svelte";
import { Button } from "$lib/components/ui";
import { signIn } from "$lib/connection";
import { m } from "$lib/paraglide/messages.js";

let username = $state("");
let password = $state("");
let error = $state<string | null>(null);
let submitting = $state(false);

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
			<div class="mb-8 flex items-center gap-2">
				<span class="grid size-9 place-items-center rounded-lg bg-accent font-bold text-accent-foreground">
					F
				</span>
				<span class="text-lg font-semibold">{m.app_name()}</span>
			</div>

			<h1 class="text-2xl font-semibold tracking-tight">{m.login_welcome()}</h1>
			<p class="mt-1.5 text-sm text-foreground-muted">{m.login_subtitle()}</p>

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

				<p class="text-center text-xs text-foreground-muted">{m.login_hint()}</p>
			</form>
		</div>
	</div>

	<!-- Right: decorative animated scene (placeholder until three.js lands). -->
	<LoginArt class="hidden lg:block" />
</div>
