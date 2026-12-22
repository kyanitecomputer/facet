<script lang="ts">
import type { Snippet } from "svelte";
import { cn } from "#lib/utils.ts";

interface Props {
	title: string;
	children: Snippet;
	actions?: Snippet;
	class?: string;
}

let { title, children, actions, class: className }: Props = $props();
</script>

<section
	class={cn(
		"flex min-h-0 flex-col",
		className,
	)}
>
	<header
		class="flex items-center justify-between gap-2 border-b-2 border-border-strong px-0.5 py-1.5"
	>
		<h2 class="font-bold">{title}</h2>
		{#if actions}
			<div class="flex items-center gap-1">{@render actions()}</div>
		{/if}
	</header>
	<div class="min-h-0 flex-1">{@render children()}</div>
</section>
