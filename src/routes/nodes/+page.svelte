<script lang="ts">
import { NodeAvailability, NodeKind } from "@kyanite/schema/schema/v1/node_pb";
import { brand } from "#brand";
import Notice from "#lib/components/Notice.svelte";
import PageHeader from "#lib/components/PageHeader.svelte";
import { Badge, type BadgeVariant, Table } from "#lib/components/ui/index.ts";
import { getTopology } from "#lib/connection.ts";
import {
	getInventoryError,
	getNodes,
	loadInventory,
} from "#lib/data/fabric.svelte.ts";
import { availabilityLabel, formatUptime } from "#lib/data/node-format.ts";
import { isConnected } from "#lib/nats.svelte.ts";
import { nodeHref } from "#lib/nav.ts";
import { m } from "#lib/paraglide/messages.js";
import { goto } from "$app/navigation";

$effect(() => {
	if (isConnected()) void loadInventory();
});

const nodes = $derived(getNodes());

// An embedded device is the only node: this page only waits for it.
const embedded = getTopology() === "embedded";
const title = $derived(embedded ? m.nav_system() : m.nodes_title());

$effect(() => {
	if (embedded && nodes.length > 0) {
		void goto(nodeHref(nodes[0].id), { replaceState: true });
	}
});

const kindLabels: Record<NodeKind, string> = {
	[NodeKind.UNSPECIFIED]: "—",
	[NodeKind.ROUTER]: "Router",
	[NodeKind.SWITCH]: "Switch",
	[NodeKind.BMC]: "BMC",
	[NodeKind.RMC]: "RMC",
};

const availabilityVariant: Record<NodeAvailability, BadgeVariant> = {
	[NodeAvailability.UNSPECIFIED]: "muted",
	[NodeAvailability.ONLINE]: "ok",
	[NodeAvailability.OFFLINE]: "error",
	[NodeAvailability.DEGRADED]: "warn",
};
</script>

<svelte:head>
	<title>{brand.name} · {title}</title>
</svelte:head>

<PageHeader {title} />

{#if nodes.length === 0 && getInventoryError()}
	<Notice tone="error" headline={m.load_error()} role="alert" />
{:else if embedded}
	<p class="text-foreground-muted">{m.node_detail_loading()}</p>
{:else if nodes.length === 0}
	<div class="border border-dashed border-border-strong p-10 text-center text-foreground-muted">
		{m.nodes_empty()}
	</div>
{:else}
	<Table>
		<thead>
			<tr>
				<th>{m.nodes_col_name()}</th>
				<th>{m.nodes_col_kind()}</th>
				<th>{m.nodes_col_availability()}</th>
				<th class="text-right">{m.nodes_col_uptime()}</th>
			</tr>
		</thead>
		<tbody>
			{#each nodes as node (node.id)}
				<tr>
					<td class="font-medium">
						<a href={nodeHref(node.id)} class="font-mono text-accent underline underline-offset-2 hover:text-accent-hover">{node.name}</a>
					</td>
					<td>{kindLabels[node.kind]}</td>
					<td>
						<Badge variant={availabilityVariant[node.availability]}>
							{availabilityLabel(node.availability)}
						</Badge>
					</td>
					<td class="text-right font-mono tabular-nums">
						{formatUptime(node.uptimeSeconds)}
					</td>
				</tr>
			{/each}
		</tbody>
	</Table>
{/if}
