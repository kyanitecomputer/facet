<!-- SPDX-License-Identifier: Apache-2.0 OR MIT -->
<!-- Copyright (c) The Kyanite Authors -->
<script lang="ts">
import { getSession, type PasswordError } from "#lib/auth/auth.svelte.ts";
import AuthShell from "#lib/components/AuthShell.svelte";
import Notice from "#lib/components/Notice.svelte";
import { Button } from "#lib/components/ui/index.ts";
import { replacePassword, signOut } from "#lib/connection.ts";
import { m } from "#lib/paraglide/messages.js";

const username = $derived(getSession()?.username ?? "");

let current = $state("");
let next = $state("");
let repeated = $state("");
let submitting = $state(false);
let problem = $state.raw<{
	error: PasswordError | "mismatch";
	reason?: string;
}>();

const headlines: Record<PasswordError | "mismatch", () => string> = {
	mismatch: m.password_mismatch,
	wrong_current: m.password_wrong,
	rejected: m.password_rejected,
	throttled: m.password_throttled,
	unconfirmed: m.password_unconfirmed,
	failed: m.password_failed,
};

async function onsubmit(event: SubmitEvent): Promise<void> {
	event.preventDefault();
	if (submitting) return;
	if (next !== repeated) {
		problem = { error: "mismatch" };
		return;
	}
	problem = undefined;
	submitting = true;
	// On success, and when the session is over, the layout takes this away.
	const result = await replacePassword(current, next);
	submitting = false;
	if (!result.ok) problem = result;
}
</script>

<!-- Instead of the app while somebody else knows the password. The device
     refuses everything else until it is changed. -->
<AuthShell
	title={m.password_title()}
	headline={m.password_title()}
	intro={m.password_intro({ username })}
>
	<form class="mt-6 flex flex-col gap-4" {onsubmit}>
		<!-- For password managers, to know whose password this is. -->
		<input type="text" name="username" autocomplete="username" value={username} readonly hidden />

		<div class="flex flex-col gap-1.5">
			<label for="current-password" class="text-sm font-medium">{m.password_current()}</label>
			<input
				id="current-password"
				type="password"
				autocomplete="current-password"
				required
				bind:value={current}
				{@attach (input) => input.focus()}
				class="field"
			/>
		</div>

		<div class="flex flex-col gap-1.5">
			<label for="new-password" class="text-sm font-medium">{m.password_new()}</label>
			<input
				id="new-password"
				type="password"
				autocomplete="new-password"
				required
				minlength="12"
				aria-describedby="password-rules"
				bind:value={next}
				class="field"
			/>
			<p id="password-rules" class="text-xs text-foreground-muted">{m.password_rules()}</p>
		</div>

		<div class="flex flex-col gap-1.5">
			<label for="repeated-password" class="text-sm font-medium">{m.password_repeat()}</label>
			<input
				id="repeated-password"
				type="password"
				autocomplete="new-password"
				required
				bind:value={repeated}
				class="field"
			/>
		</div>

		{#if problem}
			<Notice
				tone={problem.error === "unconfirmed" ? "warn" : "error"}
				headline={headlines[problem.error]()}
				role="alert"
			>
				{#if problem.error === "unconfirmed"}
					{m.password_unconfirmed_hint()}
				{:else}
					{problem.reason}
				{/if}
			</Notice>
		{/if}

		<Button type="submit" disabled={submitting}>
			{submitting ? m.password_changing() : m.password_submit()}
		</Button>
		<Button type="button" variant="outline" disabled={submitting} onclick={() => signOut()}>
			{m.user_signout()}
		</Button>
	</form>
</AuthShell>
