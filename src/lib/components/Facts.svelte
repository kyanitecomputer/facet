<!-- SPDX-License-Identifier: Apache-2.0 OR MIT -->
<!-- Copyright (c) The Kyanite Authors -->
<script lang="ts" module>
export interface Fact {
	label: string;
	value: string;
	/** Set for values people copy or compare: serial numbers, versions. */
	mono?: boolean;
}
</script>

<script lang="ts">
let { facts }: { facts: Fact[] } = $props();
</script>

<!-- Label/value sheet; values wrap under themselves. -->
<dl class="grid text-sm">
	{#each facts as fact (fact.label)}
		<div class="grid min-h-row grid-cols-[8.5rem_minmax(0,1fr)] items-center gap-3 border-b border-border px-3.5 py-1 last:border-b-0">
			<dt class="text-foreground-subtle">{fact.label}</dt>
			<dd class={["break-words", fact.mono && "font-mono"]}>{fact.value}</dd>
		</div>
	{/each}
</dl>
