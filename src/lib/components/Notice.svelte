<!-- SPDX-License-Identifier: Apache-2.0 OR MIT -->
<!-- Copyright (c) The Kyanite Authors -->
<script lang="ts" module>
export type NoticeTone = "neutral" | "accent" | "warn" | "error";
</script>

<script lang="ts">
import type { Snippet } from "svelte";
import type { HTMLAttributes } from "svelte/elements";
import { cn } from "#lib/utils.ts";

/** Other attributes, such as a live `role`, go on the text, not the buttons. */
interface Props extends HTMLAttributes<HTMLParagraphElement> {
	tone?: NoticeTone;
	/** Bold lead; carries the meaning the colour only repeats. */
	headline: string;
	children?: Snippet;
	actions?: Snippet;
}

let {
	tone = "neutral",
	headline,
	children,
	actions,
	class: className,
	...rest
}: Props = $props();

const tones: Record<NoticeTone, { box: string; headline: string }> = {
	neutral: { box: "border-border bg-surface-muted", headline: "" },
	accent: { box: "border-accent bg-selected", headline: "text-accent" },
	warn: { box: "border-warn bg-warn-tint", headline: "text-warn" },
	error: { box: "border-error bg-error-tint", headline: "text-error" },
};
</script>

<div
	class={cn(
		"flex flex-wrap items-center gap-x-4 gap-y-2 border px-3.5 py-1.5 text-sm",
		tones[tone].box,
		className,
	)}
>
	<p class="min-w-0 flex-1 basis-48 py-1" {...rest}>
		<strong class={cn("font-bold", tones[tone].headline)}>{headline}</strong>
		{#if children}
			<span class="ml-2 text-foreground-muted">{@render children()}</span>
		{/if}
	</p>
	{#if actions}
		<div class="flex flex-wrap items-center gap-2">{@render actions()}</div>
	{/if}
</div>
