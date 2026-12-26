<!-- SPDX-License-Identifier: Apache-2.0 OR MIT -->
<!-- Copyright (c) The Kyanite Authors -->
<script lang="ts" generics="T extends Fields<T>">
import Notice from "#lib/components/Notice.svelte";
import { Button } from "#lib/components/ui/index.ts";
import type { Draft, Fields } from "#lib/draft.svelte.ts";
import { m } from "#lib/paraglide/messages.js";

interface Props {
	draft: Draft<T>;
	/** Names of the fields, to list the changed ones. */
	labels: Record<keyof T, string>;
}

let { draft, labels }: Props = $props();

const dirty = $derived(draft.changed.length > 0);
const problem = $derived(dirty ? draft.problem : undefined);
</script>

<!-- Ends a settings form. It keeps its place when there is nothing to save, so
     the first edit does not shift the page. -->
<Notice
	tone={problem === "failed" ? "error" : problem ? "warn" : dirty ? "accent" : "neutral"}
	headline={problem === "failed"
		? m.settings_save_failed()
		: problem
			? m.settings_save_unconfirmed()
			: dirty
				? m.settings_unsaved()
				: m.settings_no_changes()}
	class="mt-3"
	role="status"
>
	{draft.changed.map((key) => labels[key]).join(", ")}
	{#snippet actions()}
		<Button type="button" variant="outline" size="sm" disabled={!dirty || draft.saving} onclick={() => draft.discard()}>
			{m.settings_discard()}
		</Button>
		<Button type="submit" size="sm" disabled={!dirty || draft.saving}>{m.settings_save()}</Button>
	{/snippet}
</Notice>
