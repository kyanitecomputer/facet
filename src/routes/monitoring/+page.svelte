<script lang="ts">
import { brand } from "#brand";
import MetricCard from "#lib/components/MetricCard.svelte";
import PageHeader from "#lib/components/PageHeader.svelte";
import { advertisedMetrics } from "#lib/data/capabilities.ts";
import {
	getNodes,
	loadInventory,
	startTelemetry,
} from "#lib/data/fabric.svelte.ts";
import { metricTile } from "#lib/data/metric-tiles.ts";
import { isConnected } from "#lib/nats.svelte.ts";
import { m } from "#lib/paraglide/messages.js";

$effect(() => {
	if (!isConnected()) return;
	void loadInventory();
	startTelemetry();
});

const nodes = $derived(getNodes());

// One tile per metric any node advertises, grouped by kind of measurement.
const groups = $derived.by(() => {
	const tiles = advertisedMetrics(nodes).map((a) =>
		metricTile(a, nodes.length > 1),
	);
	const byGroup = new Map<string, typeof tiles>();
	for (const tile of tiles) {
		byGroup.set(tile.group, [...(byGroup.get(tile.group) ?? []), tile]);
	}
	return [...byGroup].map(([group, items]) => ({ group, items }));
});
</script>

<svelte:head>
	<title>{brand.name} · {m.monitoring_title()}</title>
</svelte:head>

<PageHeader title={m.monitoring_title()} subtitle={m.monitoring_subtitle()} />

{#if groups.length === 0}
	<div class="rounded-lg border border-dashed border-border p-10 text-center text-foreground-muted">
		{m.monitoring_none()}
	</div>
{:else}
	<div class="flex flex-col gap-8">
		{#each groups as { group, items } (group)}
			<section>
				<h2 class="mb-3 text-sm font-semibold uppercase tracking-wide text-foreground-muted">
					{group}
				</h2>
				<div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
					{#each items as metric (metric.id)}
						<MetricCard {metric} />
					{/each}
				</div>
			</section>
		{/each}
	</div>
{/if}
