<script lang="ts">
import { SensorType } from "@kyanite/schema/schema/v1/sensor_pb";
import {
	type ManagedSystem,
	PowerState,
	ResetType,
} from "@kyanite/schema/schema/v1/system_pb";
import Trash2 from "@lucide/svelte/icons/trash-2";
import { untrack } from "svelte";
import { brand } from "#brand";
import ConfirmDialog from "#lib/components/ConfirmDialog.svelte";
import Facts from "#lib/components/Facts.svelte";
import Notice from "#lib/components/Notice.svelte";
import PageHeader from "#lib/components/PageHeader.svelte";
import Panel from "#lib/components/Panel.svelte";
import { Badge, Button, Table } from "#lib/components/ui/index.ts";
import { getTopology } from "#lib/connection.ts";
import {
	getNodes,
	getSensor,
	loadInventory,
	startTelemetry,
} from "#lib/data/fabric.svelte.ts";
import { formatMetricValue } from "#lib/data/metric-tiles.ts";
import { formatUptime } from "#lib/data/node-format.ts";
import { resetNode } from "#lib/data/power.ts";
import {
	clearSwitch,
	deleteVlan,
	getSwitchDetail,
	loadSwitch,
	setPortAdmin,
	setVlan,
} from "#lib/data/switch.svelte.ts";
import {
	aclActionLabel,
	aclTypeLabel,
	dot1xStateLabel,
	erpsStateLabel,
	lagModeLabel,
	linkLabel,
	mirrorDirectionLabel,
	portMediaLabel,
	qosSchedulerLabel,
	qosTrustLabel,
	snmpAccessLabel,
	snmpLevelLabel,
	stpRoleLabel,
	stpStateLabel,
} from "#lib/data/switch-labels.ts";
import { fetchSystem } from "#lib/data/system.ts";
import { systemFacts } from "#lib/data/system-facts.ts";
import { m } from "#lib/paraglide/messages.js";
import { isUnanswered } from "#lib/transport/unanswered.ts";
import { page } from "$app/state";

const nodeId = $derived(page.params.id ?? "");
const nodes = $derived(getNodes());
const node = $derived(nodes.find((n) => n.id === nodeId));
const detail = $derived(getSwitchDetail());

// Capability-driven: render only what the node advertises in its inventory row.
const metrics = $derived(node?.capabilities?.metrics ?? []);
const switchManagement = $derived(
	node?.capabilities?.switchManagement ?? false,
);
const powerControl = $derived(node?.capabilities?.powerControl ?? false);

// Power control: available reset actions, the last reported state, and a
// two-step confirm so a destructive action is never a single click.
const powerActions: { type: ResetType; label: () => string }[] = [
	{ type: ResetType.ON, label: () => m.power_action_on() },
	{ type: ResetType.GRACEFUL_SHUTDOWN, label: () => m.power_action_shutdown() },
	{ type: ResetType.GRACEFUL_RESTART, label: () => m.power_action_restart() },
	{ type: ResetType.FORCE_OFF, label: () => m.power_action_force_off() },
];
const powerStateLabel = $derived<Record<PowerState, string>>({
	[PowerState.UNSPECIFIED]: m.power_state_unknown(),
	[PowerState.ON]: m.power_state_on(),
	[PowerState.OFF]: m.power_state_off(),
	[PowerState.POWERING_ON]: m.power_state_transition(),
	[PowerState.POWERING_OFF]: m.power_state_transition(),
	[PowerState.PAUSED]: m.power_state_paused(),
});
let powerState = $state<PowerState>(PowerState.UNSPECIFIED);
let pendingReset = $state<ResetType | null>(null);
let resetError = $state.raw<{ unclear: boolean; headline: string }>();
let system = $state<ManagedSystem | null>(null);
const pendingLabel = $derived(
	powerActions.find((a) => a.type === pendingReset)?.label() ?? "",
);

/** Counts the actions, so that an older one does not report its state. */
let resets = 0;

async function confirmReset(): Promise<void> {
	if (pendingReset === null) return;
	const reset = ++resets;
	resetError = undefined;
	try {
		powerState = await resetNode(nodeId, pendingReset);
	} catch (err) {
		const id = nodeId;
		const unclear = isUnanswered(err);
		resetError = {
			unclear,
			headline: unclear ? m.power_unconfirmed() : m.power_failed(),
		};
		if (!unclear) return;
		const now = await fetchSystem(id);
		if (now && id === nodeId && reset === resets) powerState = now.powerState;
	}
}

// Inventory feeds the node identity + capabilities; load it if not present.
// Untracked, or an empty reply, being a new list, would ask again without end.
$effect(() => {
	if (untrack(getNodes).length === 0) void loadInventory();
});

// Live telemetry feeds the monitoring tiles (idempotent; subscribes once).
$effect(() => {
	startTelemetry();
});

// The node's own identity and current power state (GetSystem), so the power
// panel is right on load and not only after an action.
$effect(() => {
	const id = nodeId;
	if (!id) return;
	let stale = false;
	void fetchSystem(id).then((s) => {
		if (stale) return;
		system = s;
		if (s) powerState = s.powerState;
	});
	return () => {
		stale = true;
		system = null;
		powerState = PowerState.UNSPECIFIED;
	};
});

// Pull the full switch detail only when the node advertises switch management.
$effect(() => {
	if (nodeId && switchManagement) void loadSwitch(nodeId);
	return () => clearSwitch();
});

function portList(ports: number[]): string {
	return ports.length > 0 ? ports.join(", ") : "—";
}

function parsePorts(value: string): number[] {
	return value
		.split(",")
		.map((v) => Number.parseInt(v.trim(), 10))
		.filter((n) => Number.isInteger(n));
}

// New-VLAN form.
let newVlanVid = $state<number>();
let newVlanName = $state("");
let newVlanUntagged = $state("");

async function submitVlan(event: SubmitEvent): Promise<void> {
	event.preventDefault();
	if (!newVlanVid) return;
	await setVlan(nodeId, {
		vid: newVlanVid,
		name: newVlanName,
		untaggedPorts: parsePorts(newVlanUntagged),
	});
	newVlanVid = undefined;
	newVlanName = "";
	newVlanUntagged = "";
}

/** Latest sampled value for a sensor id, formatted, or a dash. */
function latestValue(sensorId: string, type: SensorType): string {
	const series = getSensor(nodeId, sensorId);
	const v = series?.values.at(-1);
	return v === undefined ? m.metric_no_data() : formatMetricValue(v, type);
}
</script>

<svelte:head>
	<title>{brand.name} · {node?.name ?? nodeId}</title>
</svelte:head>

{#if getTopology() === "fabric"}
	<a href="/nodes" class="mb-2 block w-fit text-sm text-accent underline underline-offset-2 hover:text-accent-hover">{m.node_detail_back()}</a>
{/if}

<PageHeader title={node?.name ?? nodeId} subtitle={detail?.info?.model} />

{#if nodes.length > 0 && !node}
	<p class="text-foreground-muted">{m.node_detail_not_found()}</p>
{:else if node}
	<div class="flex flex-col gap-7">
		<!-- Monitoring: one live tile per advertised metric (omitted if none). -->
		{#if metrics.length > 0}
			<Panel title={m.node_detail_section_monitoring()}>
				<div class="grid gap-4 p-4 sm:grid-cols-2 lg:grid-cols-3">
					{#each metrics as metric (metric.id)}
						<div class="border border-border bg-surface-muted p-3">
							<div class="text-sm text-foreground-muted">{metric.label}</div>
							<div class="font-mono text-2xl font-semibold tabular-nums">
								{latestValue(metric.id, metric.type)}
								<span class="text-sm font-normal text-foreground-muted">{metric.unit}</span>
							</div>
						</div>
					{/each}
				</div>
			</Panel>
		{/if}

		<!-- Identity as the node reports it (GetSystem). -->
		{#if system && (system.manufacturer || system.model || system.serialNumber || system.firmwareVersion)}
			<Panel title={m.system_section()}>
				<Facts facts={systemFacts(system)} />
			</Panel>
		{/if}

		<!-- Power control: shown only when the node advertises it. -->
		{#if powerControl}
			<Panel title={m.power_section()}>
				<div class="flex flex-col gap-4 p-4">
					<div class="flex items-center gap-2 text-sm">
						<span class="text-foreground-muted">{m.power_current()}</span>
						<Badge variant={powerState === PowerState.ON ? "ok" : powerState === PowerState.OFF ? "muted" : "warn"}>
							{powerStateLabel[powerState]}
						</Badge>
					</div>
					{#if resetError}
						<Notice tone={resetError.unclear ? "warn" : "error"} headline={resetError.headline} role="alert" />
					{/if}
					<div class="flex flex-wrap gap-2">
						{#each powerActions as action (action.type)}
							<Button
								variant={action.type === ResetType.FORCE_OFF ? "destructive" : "outline"}
								size="sm"
								onclick={() => {
									pendingReset = action.type;
								}}
							>
								{action.label()}
							</Button>
						{/each}
					</div>
					<ConfirmDialog
						open={pendingReset !== null}
						headline={pendingLabel}
						confirmLabel={m.action_confirm()}
						cancelLabel={m.action_cancel()}
						onconfirm={confirmReset}
						onclose={() => {
							pendingReset = null;
						}}
					>
						{m.power_confirm()}
					</ConfirmDialog>
				</div>
			</Panel>
		{/if}

		{#if switchManagement && detail}
			{@const info = detail.info}
			{#if info}
			<Panel title={node?.name ?? nodeId}>
				<Facts
					facts={[
						{ label: m.switch_info_model(), value: info.model },
						{ label: m.switch_info_serial(), value: info.serialNumber, mono: true },
						{ label: m.switch_info_firmware(), value: info.firmwareVersion, mono: true },
						{ label: m.switch_info_mgmt_ip(), value: info.managementIp, mono: true },
						{ label: m.switch_info_mgmt_mac(), value: info.managementMac, mono: true },
						{ label: m.switch_info_uptime(), value: formatUptime(info.uptimeSeconds), mono: true },
					]}
				/>
			</Panel>
		{/if}

		<!-- Ports -->
		<Panel title={m.switch_section_ports()}>
			<Table>
				<thead>
					<tr>
						<th>{m.col_label()}</th>
						<th>{m.col_media()}</th>
						<th>{m.col_admin()}</th>
						<th>{m.col_link()}</th>
						<th class="text-right">{m.col_speed()}</th>
						<th>{m.col_description()}</th>
					</tr>
				</thead>
				<tbody>
					{#each detail.ports as port (port.index)}
						<tr>
							<td class="font-mono">{port.label}</td>
							<td>{portMediaLabel[port.media]}</td>
							<td>
								{#if port.index === 31}
									<Badge variant="ok">up</Badge>
								{:else}
									<button
										type="button"
										class="cursor-pointer"
										aria-label={m.switch_port_admin_toggle()}
										onclick={() => setPortAdmin(nodeId, port.index, !port.adminUp)}
									>
										<Badge variant={port.adminUp ? "ok" : "muted"}>
											{port.adminUp ? "up" : "down"}
										</Badge>
									</button>
								{/if}
							</td>
							<td>
								<Badge variant={linkLabel[port.link] === "up" ? "ok" : "muted"}>
									{linkLabel[port.link]}
								</Badge>
							</td>
							<td class="text-right tabular-nums">
								{port.speedMbps > 0 ? `${port.speedMbps} Mbps` : "—"}
							</td>
							<td class="text-foreground-muted">{port.description || "—"}</td>
						</tr>
					{/each}
				</tbody>
			</Table>
		</Panel>

		<!-- VLANs -->
		<Panel title={m.switch_section_vlans()}>
			<Table>
				<thead>
					<tr>
						<th>{m.col_vid()}</th>
						<th>{m.col_name()}</th>
						<th>{m.col_untagged()}</th>
						<th>{m.col_tagged()}</th>
						<th class="text-right">{m.col_actions()}</th>
					</tr>
				</thead>
				<tbody>
					{#each detail.vlans as vlan (vlan.vid)}
						<tr>
							<td class="tabular-nums">{vlan.vid}</td>
							<td>{vlan.name}</td>
							<td class="font-mono">{portList(vlan.untaggedPorts)}</td>
							<td class="font-mono">{portList(vlan.taggedPorts)}</td>
							<td class="text-right">
								{#if vlan.vid !== 1}
									<Button
										variant="ghost"
										size="icon"
										aria-label={m.action_delete()}
										onclick={() => deleteVlan(nodeId, vlan.vid)}
									>
										<Trash2 class="size-4" aria-hidden="true" />
									</Button>
								{/if}
							</td>
						</tr>
					{/each}
				</tbody>
			</Table>

			<form class="flex flex-wrap items-end gap-3 border-t border-border p-3" onsubmit={submitVlan}>
				<label class="flex flex-col gap-1 text-sm">
					<span class="text-foreground-muted">{m.col_vid()}</span>
					<input
						type="number"
						bind:value={newVlanVid}
						min="2"
						max="4094"
						required
						class="w-24 field tabular-nums"
					/>
				</label>
				<label class="flex flex-col gap-1 text-sm">
					<span class="text-foreground-muted">{m.col_name()}</span>
					<input bind:value={newVlanName} class="field" />
				</label>
				<label class="flex flex-col gap-1 text-sm">
					<span class="text-foreground-muted">{m.col_untagged()}</span>
					<input
						bind:value={newVlanUntagged}
						placeholder="1, 2, 3"
						class="field font-mono"
					/>
				</label>
				<Button type="submit" size="sm">{m.switch_vlan_add()}</Button>
			</form>
		</Panel>

		<!-- LLDP -->
		<Panel title={m.switch_section_lldp()}>
			{#if detail.lldpNeighbors.length === 0}
				<p class="p-4 text-foreground-muted">{m.switch_empty()}</p>
			{:else}
				<Table>
					<thead>
						<tr>
							<th>{m.col_port()}</th>
							<th>{m.col_system()}</th>
							<th>{m.col_port_id()}</th>
							<th class="text-right">{m.col_ttl()}</th>
						</tr>
					</thead>
					<tbody>
						{#each detail.lldpNeighbors as n (n.localPort + n.chassisId)}
							<tr>
								<td class="tabular-nums">{n.localPort}</td>
								<td>
									{n.systemName}
									<span class="block text-xs text-foreground-muted">{n.chassisId}</span>
								</td>
								<td class="font-mono">{n.portId}</td>
								<td class="text-right tabular-nums">{n.ttlSeconds}s</td>
							</tr>
						{/each}
					</tbody>
				</Table>
			{/if}
		</Panel>

		<!-- RSTP -->
		<Panel title={m.switch_section_rstp()}>
			{#if !detail.rstp?.enabled}
				<p class="p-4 text-foreground-muted">{m.switch_rstp_disabled()}</p>
			{:else}
				<div class="flex gap-6 px-3 py-2 text-sm text-foreground-muted">
					<span>{m.switch_rstp_root()}: <span class="font-mono text-foreground">{detail.rstp.rootBridge}</span></span>
					<span>{m.switch_rstp_priority()}: <span class="text-foreground">{detail.rstp.bridgePriority}</span></span>
				</div>
				<Table>
					<thead>
						<tr>
							<th>{m.col_port()}</th>
							<th>{m.col_role()}</th>
							<th>{m.col_state()}</th>
							<th class="text-right">{m.col_cost()}</th>
						</tr>
					</thead>
					<tbody>
						{#each detail.rstp.ports as p (p.port)}
							<tr>
								<td class="tabular-nums">{p.port}</td>
								<td>{stpRoleLabel[p.role]}</td>
								<td>{stpStateLabel[p.state]}</td>
								<td class="text-right tabular-nums">{p.pathCost}</td>
							</tr>
						{/each}
					</tbody>
				</Table>
			{/if}
		</Panel>

		<!-- Link aggregation -->
		<Panel title={m.switch_section_lag()}>
			{#if detail.linkAggregation.length === 0}
				<p class="p-4 text-foreground-muted">{m.switch_empty()}</p>
			{:else}
				<Table>
					<thead>
						<tr>
							<th>{m.col_name()}</th>
							<th>{m.col_mode()}</th>
							<th>{m.col_members()}</th>
						</tr>
					</thead>
					<tbody>
						{#each detail.linkAggregation as lag (lag.id)}
							<tr>
								<td>{lag.name}</td>
								<td>{lagModeLabel[lag.mode]}</td>
								<td class="font-mono">{portList(lag.memberPorts)}</td>
							</tr>
						{/each}
					</tbody>
				</Table>
			{/if}
		</Panel>

		<!-- IGMP snooping -->
		<Panel title={m.switch_section_igmp()}>
			{#if !detail.igmpSnooping?.enabled}
				<p class="p-4 text-foreground-muted">{m.switch_igmp_disabled()}</p>
			{:else}
				<div class="px-3 py-2 text-sm text-foreground-muted">
					{m.switch_igmp_querier()}: <span class="text-foreground">{detail.igmpSnooping.querierIntervalSeconds}s</span>
				</div>
				<Table>
					<thead>
						<tr>
							<th>{m.col_group()}</th>
							<th>{m.col_vlan()}</th>
							<th>{m.col_ports()}</th>
						</tr>
					</thead>
					<tbody>
						{#each detail.igmpSnooping.groups as g (g.groupAddress + g.vlan)}
							<tr>
								<td class="font-mono">{g.groupAddress}</td>
								<td class="tabular-nums">{g.vlan}</td>
								<td class="font-mono">{portList(g.ports)}</td>
							</tr>
						{/each}
					</tbody>
				</Table>
			{/if}
		</Panel>

		<!-- Storm control -->
		<Panel title={m.switch_section_storm()}>
			{#if detail.stormControl.length === 0}
				<p class="p-4 text-foreground-muted">{m.switch_empty()}</p>
			{:else}
				<Table>
					<thead>
						<tr>
							<th>{m.col_port()}</th>
							<th class="text-right">{m.col_broadcast()}</th>
							<th class="text-right">{m.col_multicast()}</th>
							<th class="text-right">{m.col_unknown_unicast()}</th>
						</tr>
					</thead>
					<tbody>
						{#each detail.stormControl as s (s.port)}
							<tr>
								<td class="tabular-nums">{s.port}</td>
								<td class="text-right tabular-nums">{s.broadcastPps || "—"}</td>
								<td class="text-right tabular-nums">{s.multicastPps || "—"}</td>
								<td class="text-right tabular-nums">{s.unknownUnicastPps || "—"}</td>
							</tr>
						{/each}
					</tbody>
				</Table>
			{/if}
		</Panel>

		<!-- QoS -->
		<Panel title={m.switch_section_qos()}>
			<div class="px-3 py-2 text-sm text-foreground-muted">
				{m.col_mode()}: <span class="text-foreground">{qosSchedulerLabel[detail.qos?.scheduler ?? 0]}</span>
			</div>
			<Table>
				<thead>
					<tr>
						<th>{m.col_port()}</th>
						<th>{m.col_trust()}</th>
						<th class="text-right">{m.col_priority()}</th>
					</tr>
				</thead>
				<tbody>
					{#each detail.qos?.ports ?? [] as q (q.port)}
						<tr>
							<td class="tabular-nums">{q.port}</td>
							<td>{qosTrustLabel[q.trust]}</td>
							<td class="text-right tabular-nums">{q.defaultPriority}</td>
						</tr>
					{/each}
				</tbody>
			</Table>
		</Panel>

		<!-- Port mirroring -->
		<Panel title={m.switch_section_mirror()}>
			{#if detail.mirrorSessions.length === 0}
				<p class="p-4 text-foreground-muted">{m.switch_empty()}</p>
			{:else}
				<Table>
					<thead>
						<tr>
							<th>#</th>
							<th>{m.col_direction()}</th>
							<th>{m.col_source()}</th>
							<th>{m.col_destination()}</th>
						</tr>
					</thead>
					<tbody>
						{#each detail.mirrorSessions as ms (ms.id)}
							<tr>
								<td class="tabular-nums">{ms.id}</td>
								<td>{mirrorDirectionLabel[ms.direction]}</td>
								<td class="font-mono">{portList(ms.sourcePorts)}</td>
								<td class="font-mono">{ms.destinationPort}</td>
							</tr>
						{/each}
					</tbody>
				</Table>
			{/if}
		</Panel>

		<!-- ACLs -->
		<Panel title={m.switch_section_acl()}>
			{#if detail.aclRules.length === 0}
				<p class="p-4 text-foreground-muted">{m.switch_empty()}</p>
			{:else}
				<Table>
					<thead>
						<tr>
							<th class="text-right">{m.col_priority()}</th>
							<th>{m.col_type()}</th>
							<th>{m.col_action()}</th>
							<th>{m.col_match()}</th>
						</tr>
					</thead>
					<tbody>
						{#each detail.aclRules as rule (rule.id)}
							<tr>
								<td class="text-right tabular-nums">{rule.priority}</td>
								<td>{aclTypeLabel[rule.type]}</td>
								<td>
									<Badge variant={aclActionLabel[rule.action] === "Permit" ? "ok" : "error"}>
										{aclActionLabel[rule.action]}
									</Badge>
								</td>
								<td class="font-mono text-xs">{rule.match}</td>
							</tr>
						{/each}
					</tbody>
				</Table>
			{/if}
		</Panel>

		<!-- ERPS -->
		<Panel title={m.switch_section_erps()}>
			{#if detail.erpsRings.length === 0}
				<p class="p-4 text-foreground-muted">{m.switch_empty()}</p>
			{:else}
				<Table>
					<thead>
						<tr>
							<th>#</th>
							<th>{m.col_state()}</th>
							<th>{m.col_ports()}</th>
							<th>{m.col_vlan()}</th>
							<th>{m.col_blocked()}</th>
						</tr>
					</thead>
					<tbody>
						{#each detail.erpsRings as ring (ring.id)}
							<tr>
								<td class="tabular-nums">{ring.id}</td>
								<td>{erpsStateLabel[ring.state]}</td>
								<td class="font-mono">{ring.port0}, {ring.port1}</td>
								<td class="tabular-nums">{ring.controlVlan}</td>
								<td class="tabular-nums">{ring.blockedPort}</td>
							</tr>
						{/each}
					</tbody>
				</Table>
			{/if}
		</Panel>

		<!-- 802.1X -->
		<Panel title={m.switch_section_dot1x()}>
			{#if !detail.dot1x?.enabled}
				<p class="p-4 text-foreground-muted">{m.switch_dot1x_disabled()}</p>
			{:else}
				<div class="px-3 py-2 text-sm text-foreground-muted">
					{m.switch_dot1x_radius()}: <span class="font-mono text-foreground">{detail.dot1x.radiusServer}</span>
				</div>
				<Table>
					<thead>
						<tr>
							<th>{m.col_port()}</th>
							<th>{m.col_state()}</th>
							<th>{m.col_authenticated()}</th>
						</tr>
					</thead>
					<tbody>
						{#each detail.dot1x.ports as p (p.port)}
							<tr>
								<td class="tabular-nums">{p.port}</td>
								<td>{dot1xStateLabel[p.state]}</td>
								<td>
									<Badge variant={p.authenticated ? "ok" : "muted"}>
										{p.authenticated ? m.label_yes() : m.label_no()}
									</Badge>
								</td>
							</tr>
						{/each}
					</tbody>
				</Table>
			{/if}
		</Panel>

		<!-- SNMP -->
		<Panel title={m.switch_section_snmp()}>
			{#if !detail.snmp?.enabled}
				<p class="p-4 text-foreground-muted">{m.switch_snmp_disabled()}</p>
			{:else}
				<div class="grid gap-1 px-3 py-2 text-sm text-foreground-muted">
					<span>{detail.snmp.location}</span>
					<span class="font-mono">{detail.snmp.contact}</span>
				</div>
				<div class="px-3 py-2 text-xs font-medium text-foreground-muted">{m.switch_snmp_communities()}</div>
				<Table>
					<thead>
						<tr>
							<th>{m.col_community()}</th>
							<th>{m.col_access()}</th>
						</tr>
					</thead>
					<tbody>
						{#each detail.snmp.communities as c (c.community)}
							<tr>
								<td class="font-mono">{c.community}</td>
								<td>{snmpAccessLabel[c.access]}</td>
							</tr>
						{/each}
					</tbody>
				</Table>
				{#if detail.snmp.v3Users.length > 0}
					<div class="px-3 py-2 text-xs font-medium text-foreground-muted">{m.switch_snmp_v3()}</div>
					<Table>
						<thead>
							<tr>
								<th>{m.col_user()}</th>
								<th>{m.col_level()}</th>
								<th>{m.col_auth()}</th>
								<th>{m.col_priv()}</th>
							</tr>
						</thead>
						<tbody>
							{#each detail.snmp.v3Users as u (u.name)}
								<tr>
									<td>{u.name}</td>
									<td>{snmpLevelLabel[u.level]}</td>
									<td>{u.authProtocol || "—"}</td>
									<td>{u.privProtocol || "—"}</td>
								</tr>
							{/each}
						</tbody>
					</Table>
				{/if}
			{/if}
		</Panel>
		{/if}

		{#if !switchManagement && metrics.length === 0 && !powerControl}
			<p class="text-foreground-muted">{m.node_detail_no_detail()}</p>
		{/if}
	</div>
{:else}
	<p class="text-foreground-muted">{m.node_detail_loading()}</p>
{/if}
