<!-- SPDX-License-Identifier: Apache-2.0 OR MIT -->
<!-- Copyright (c) The Kyanite Authors -->
<script lang="ts">
import Menu from "@lucide/svelte/icons/menu";
import X from "@lucide/svelte/icons/x";
import { getSession } from "#lib/auth/auth.svelte.ts";
import BrandMark from "#lib/components/BrandMark.svelte";
import LanguageSwitcher from "#lib/components/LanguageSwitcher.svelte";
import StatusBadge from "#lib/components/StatusBadge.svelte";
import ThemeToggle from "#lib/components/ThemeToggle.svelte";
import { Button, type ButtonProps } from "#lib/components/ui/index.ts";
import { signOut as disconnectSession, getTopology } from "#lib/connection.ts";
import { getNodes } from "#lib/data/fabric.svelte.ts";
import { leaveWith } from "#lib/leave-guard.ts";
import { getMockScenarioName } from "#lib/nats.svelte.ts";
import { visibleNavItems } from "#lib/nav.ts";
import { m } from "#lib/paraglide/messages.js";
import { cn } from "#lib/utils.ts";
import { afterNavigate, goto } from "$app/navigation";
import { page } from "$app/state";

function isActive(href: string): boolean {
	const path = page.url.pathname;
	return href === "/" ? path === "/" : path.startsWith(href);
}

const user = $derived(getSession());
// What the discovered nodes support decides which items there are.
const items = $derived(visibleNavItems(getNodes(), getTopology()));
// Only set when the in-process mock backend is active (dev/test).
const mockScenario = $derived(getMockScenarioName());

// Below `lg` the rail is a top bar and everything under it a menu.
let open = $state(false);
let toggle = $state<ButtonProps["ref"]>(null);

afterNavigate(() => {
	open = false;
});

function onkeydown(event: KeyboardEvent): void {
	if (!open || event.key !== "Escape") return;
	open = false;
	toggle?.focus();
}

async function signOut(): Promise<void> {
	await disconnectSession();
	await goto("/login");
}
</script>

<svelte:window {onkeydown} />

<header
	class="flex max-h-dvh shrink-0 flex-col border-b border-border-strong bg-band lg:w-60 lg:border-r lg:border-b-0"
>
	<div class="flex shrink-0 items-center gap-3 px-4 py-2 lg:flex-wrap lg:px-5 lg:py-5">
		<a href="/" class="mr-auto"><BrandMark /></a>
		<StatusBadge />
		<Button
			bind:ref={toggle}
			variant="ghost"
			size="icon"
			class="lg:hidden"
			aria-label={m.nav_menu()}
			aria-expanded={open}
			aria-controls="app-menu"
			onclick={() => {
				open = !open;
			}}
		>
			{#if open}
				<X class="size-5" aria-hidden="true" />
			{:else}
				<Menu class="size-5" aria-hidden="true" />
			{/if}
		</Button>
	</div>

	<div
		id="app-menu"
		class={cn("min-h-0 flex-1 flex-col overflow-y-auto lg:flex", open ? "flex" : "hidden")}
	>
		<nav aria-label={m.nav_menu()}>
			<ul class="border-t border-border-strong text-sm">
				{#each items as item (item.label)}
					{@const Icon = item.icon}
					<li>
						<a
							href={item.href}
							aria-current={isActive(item.href) ? "page" : undefined}
							class="nav-row min-h-11 gap-2.5 border-border-strong px-5"
						>
							<Icon class="size-4" aria-hidden="true" />
							{item.label()}
						</a>
					</li>
				{/each}
			</ul>
		</nav>

		<div class="mt-auto flex flex-col gap-3 px-5 py-4">
			{#if user}
				<div class="flex items-center justify-between gap-3">
					<span class="truncate font-mono text-sm">{user.username}</span>
					<Button variant="outline" size="sm" onclick={() => leaveWith(signOut)}>
						{m.user_signout()}
					</Button>
				</div>
			{/if}
			<div class="flex items-center justify-between gap-3">
				<LanguageSwitcher />
				<ThemeToggle />
			</div>
			{#if mockScenario}
				<p class="text-xs text-foreground-muted">
					{m.mock_scenario_label()}: <span class="font-mono">{mockScenario}</span>
				</p>
			{/if}
		</div>
	</div>
</header>
