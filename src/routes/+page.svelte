<script lang="ts">
import { NodeAvailability } from "@kyanite/schema/schema/v1/node_pb";
import { SensorType } from "@kyanite/schema/schema/v1/sensor_pb";
import type { ManagedSystem } from "@kyanite/schema/schema/v1/system_pb";
import Star from "@lucide/svelte/icons/star";
import { brand } from "#brand";
import Facts, { type Fact } from "#lib/components/Facts.svelte";
import MetricCard from "#lib/components/MetricCard.svelte";
import PageHeader from "#lib/components/PageHeader.svelte";
import Panel from "#lib/components/Panel.svelte";
import {
	TimeSeriesChart,
	type TimeSeriesData,
	type TimeSeriesSeries,
} from "#lib/components/ui/chart/index.ts";
import {
	Button,
	Card,
	CardContent,
	CardHeader,
	CardTitle,
} from "#lib/components/ui/index.ts";
import { getFavorites } from "#lib/dashboard.svelte.ts";
import { advertisedMetrics } from "#lib/data/capabilities.ts";
import {
	getNodes,
	getSensor,
	loadInventory,
	startTelemetry,
} from "#lib/data/fabric.svelte.ts";
import { metricTile } from "#lib/data/metric-tiles.ts";
import { availabilityLabel, formatUptime } from "#lib/data/node-format.ts";
import { fetchSystem } from "#lib/data/system.ts";
import { systemFacts } from "#lib/data/system-facts.ts";
import { isConnected } from "#lib/nats.svelte.ts";
import { nodeHref } from "#lib/nav.ts";
import { m } from "#lib/paraglide/messages.js";

// Pull live inventory + telemetry once a backend (real or mock) is connected.
// Telemetry only flows where the transport has a stream path.
$effect(() => {
	if (!isConnected()) return;
	void loadInventory();
	startTelemetry();
});

const nodes = $derived(getNodes());
// A device that is the only node (an embedded BMC) gets a device overview.
const device = $derived(nodes.length === 1 ? nodes[0] : undefined);

const onlineCount = $derived(
	nodes.filter((n) => n.availability === NodeAvailability.ONLINE).length,
);
// The fabric has been up at least as long as its youngest node.
const fabricUptime = $derived.by(() => {
	if (nodes.length === 0) return "—";
	let youngest = nodes[0].uptimeSeconds;
	for (const node of nodes) {
		if (node.uptimeSeconds < youngest) youngest = node.uptimeSeconds;
	}
	return formatUptime(youngest);
});

const cards = $derived([
	{
		label: m.overview_card_nodes(),
		value: nodes.length > 0 ? String(nodes.length) : "—",
	},
	{
		label: m.overview_card_online(),
		value: nodes.length > 0 ? `${onlineCount} / ${nodes.length}` : "—",
	},
	{ label: m.overview_card_uptime(), value: fabricUptime },
]);

// What the device says about itself (GetSystem); absent until it answers.
let system = $state<ManagedSystem | null>(null);
const deviceId = $derived(device?.id);
$effect(() => {
	const id = deviceId;
	if (!id) return;
	let stale = false;
	void fetchSystem(id).then((s) => {
		if (!stale) system = s;
	});
	return () => {
		stale = true;
		system = null;
	};
});

const deviceFacts = $derived<Fact[]>(
	device
		? [
				{
					label: m.overview_card_status(),
					value: availabilityLabel(device.availability),
				},
				{
					label: m.overview_card_uptime_device(),
					value: formatUptime(device.uptimeSeconds),
					mono: true,
				},
			]
		: [],
);

const availabilityDot: Record<NodeAvailability, string> = {
	[NodeAvailability.UNSPECIFIED]: "bg-foreground-subtle",
	[NodeAvailability.ONLINE]: "bg-ok",
	[NodeAvailability.OFFLINE]: "bg-error",
	[NodeAvailability.DEGRADED]: "bg-warn",
};

// Metrics are whatever the nodes advertise; none advertised, nothing to pin.
const advertised = $derived(advertisedMetrics(nodes));
const favorites = $derived(
	getFavorites()
		.map((key) => advertised.find((a) => a.key === key))
		.filter((a) => a !== undefined)
		.map((a) => metricTile(a, nodes.length > 1)),
);

// The chart follows the first advertised temperature, else the first metric.
const chartMetric = $derived(
	advertised.find((a) => a.descriptor.type === SensorType.TEMPERATURE) ??
		advertised[0],
);
const chartSeries = $derived(
	chartMetric
		? getSensor(chartMetric.nodeId, chartMetric.descriptor.id)
		: undefined,
);
const telemetry = $derived<TimeSeriesData | undefined>(
	chartSeries && chartSeries.ts.length > 0
		? [chartSeries.ts, chartSeries.values]
		: undefined,
);
const telemetrySeries = $derived<TimeSeriesSeries[]>(
	chartMetric
		? [
				{
					label: chartMetric.descriptor.unit
						? `${chartMetric.descriptor.label} ${chartMetric.descriptor.unit}`
						: chartMetric.descriptor.label,
				},
			]
		: [],
);
</script>

<svelte:head>
	<title>{brand.name} · {device ? m.overview_title_device() : m.overview_title()}</title>
</svelte:head>

<PageHeader
	title={device ? m.overview_title_device() : m.overview_title()}
	subtitle={device ? m.overview_subtitle_device() : m.overview_subtitle()}
/>

{#if device}
	<Card class="grid gap-x-10 gap-y-5 p-5 lg:grid-cols-2">
		<div>
			<h2 class="mb-2 flex min-h-8 items-center gap-3 text-xl font-bold">
				<span
					class="size-3 shrink-0 rounded-full {availabilityDot[device.availability]}"
					aria-hidden="true"
				></span>
				<a
					href={nodeHref(device.id)}
					class="font-mono underline decoration-border-strong underline-offset-4 hover:decoration-foreground"
					>{device.name}</a
				>
			</h2>
			<Facts facts={deviceFacts} />
		</div>
		{#if system}
			<Panel title={m.system_section()}>
				<Facts facts={systemFacts(system)} />
			</Panel>
		{/if}
	</Card>
{:else}
	<div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
		{#each cards as card (card.label)}
			<Card>
				<CardHeader>
					<CardTitle>{card.label}</CardTitle>
				</CardHeader>
				<CardContent>
					<p class="font-mono text-2xl font-semibold tabular-nums">{card.value}</p>
				</CardContent>
			</Card>
		{/each}
	</div>
{/if}

{#if advertised.length > 0}
<div class="mt-8">
	<Panel title={m.dashboard_favorites()}>
		{#if favorites.length === 0}
			<div
				class="mt-3 flex flex-col items-center gap-3 border border-dashed border-border-strong p-10 text-center"
			>
				<Star class="size-6 text-foreground-muted" aria-hidden="true" />
				<div>
					<p class="font-medium">{m.dashboard_empty_title()}</p>
					<p class="mt-1 text-sm text-foreground-muted">
						{m.dashboard_empty_body()}
					</p>
				</div>
				<Button variant="outline" size="sm" href="/monitoring">
					{m.dashboard_browse()}
				</Button>
			</div>
		{:else}
			<div class="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
				{#each favorites as metric (metric.id)}
					<MetricCard {metric} />
				{/each}
			</div>
		{/if}
	</Panel>
</div>

{#if chartMetric}
	<div class="mt-8">
		<Card>
			<CardHeader>
				<CardTitle>{m.overview_telemetry()} · {chartMetric.descriptor.label}</CardTitle>
			</CardHeader>
			<CardContent>
				{#if telemetry}
					<TimeSeriesChart data={telemetry} series={telemetrySeries} />
				{:else}
					<p class="py-10 text-center text-sm text-foreground-muted">{m.overview_telemetry_waiting()}</p>
				{/if}
			</CardContent>
		</Card>
	</div>
{/if}
{/if}
