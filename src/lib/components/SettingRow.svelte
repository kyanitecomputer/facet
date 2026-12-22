<!-- SPDX-License-Identifier: Apache-2.0 OR MIT -->
<!-- Copyright (c) The Kyanite Authors -->
<script lang="ts">
import type { Snippet } from "svelte";
import { cn } from "#lib/utils.ts";

interface Props {
	label: string;
	/** The draft differs from what the device has. */
	changed?: boolean;
	/** The form control, or read-only content. */
	children: Snippet;
	/** Wraps the row in a <label>; turn off for read-only rows. */
	control?: boolean;
	/** Small control: keep it beside the label on a narrow screen too. */
	inline?: boolean;
}

let {
	label,
	changed = false,
	children,
	control = true,
	inline = false,
}: Props = $props();
</script>

<!-- One setting per ruled row. The bar of a changed row is a shadow, so it
     never moves the label. -->
<svelte:element
	this={control ? "label" : "div"}
	class={cn(
		"grid min-h-row items-center gap-x-3 gap-y-1 border-b border-border px-3.5 py-1.5 text-sm sm:grid-cols-[14rem_minmax(0,26rem)]",
		inline ? "grid-cols-[1fr_auto]" : undefined,
		changed ? "shadow-[inset_4px_0_0_var(--accent)]" : undefined,
	)}
>
	<span class={changed ? "font-bold" : "text-foreground-muted"}>
		{label}{#if changed}<span class="ml-1 text-accent" aria-hidden="true">*</span>{/if}
	</span>
	{@render children()}
</svelte:element>
