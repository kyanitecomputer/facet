<!-- SPDX-License-Identifier: Apache-2.0 OR MIT -->
<!-- Copyright (c) The Kyanite Authors -->
<script lang="ts">
import type { Snippet } from "svelte";
import Notice from "#lib/components/Notice.svelte";
import { Button } from "#lib/components/ui/index.ts";

interface Props {
	open: boolean;
	headline: string;
	children: Snippet;
	confirmLabel: string;
	cancelLabel: string;
	onconfirm: () => void;
	/** Called however the dialog closes; must reset `open`. */
	onclose: () => void;
}

let {
	open,
	headline,
	children,
	confirmLabel,
	cancelLabel,
	onconfirm,
	onclose,
}: Props = $props();

const id = $props.id();
let dialog = $state<HTMLDialogElement>();

$effect(() => {
	if (open) dialog?.showModal();
});

function close(confirmed = false): void {
	dialog?.close();
	if (confirmed) onconfirm();
	onclose();
}
</script>

<!-- Asks before something is lost. The browser keeps the focus inside, starting
     at the safe choice, and returns it to where it was. -->
<dialog
	bind:this={dialog}
	role="alertdialog"
	aria-labelledby={id}
	class="m-auto w-[calc(100%-2rem)] max-w-xl bg-surface text-foreground backdrop:bg-black/50"
	onclose={() => {
		// For Escape. The event comes late, so after a button it may find the
		// dialog open again.
		if (open && !dialog?.open) onclose();
	}}
>
	<Notice {id} tone="warn" {headline}>
		{@render children()}
		{#snippet actions()}
			<Button variant="outline" size="sm" onclick={() => close()}>
				{cancelLabel}
			</Button>
			<Button
				variant="destructive"
				size="sm"
				onclick={() => close(true)}
			>
				{confirmLabel}
			</Button>
		{/snippet}
	</Notice>
</dialog>
