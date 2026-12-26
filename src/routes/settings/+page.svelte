<script lang="ts">
import { timestampDate } from "@bufbuild/protobuf/wkt";
import { ConnectError } from "@connectrpc/connect";
import { UserRole } from "@kyanite/schema/schema/v1/auth_pb";
import { AddressMode } from "@kyanite/schema/schema/v1/settings_pb";
import Trash2 from "@lucide/svelte/icons/trash-2";
import { brand } from "#brand";
import ConfirmDialog from "#lib/components/ConfirmDialog.svelte";
import LanguageSwitcher from "#lib/components/LanguageSwitcher.svelte";
import Notice from "#lib/components/Notice.svelte";
import PageHeader from "#lib/components/PageHeader.svelte";
import Panel from "#lib/components/Panel.svelte";
import SaveBar from "#lib/components/SaveBar.svelte";
import SettingRow from "#lib/components/SettingRow.svelte";
import { Badge, Button, Table } from "#lib/components/ui/index.ts";
import {
	createUser,
	deleteUser,
	getSettings,
	getUsers,
	loadSettings,
	loadUsers,
	reloadSettings,
	setNetworkSettings,
	setServiceSettings,
	setTimeSettings,
	setUserRole,
} from "#lib/data/settings.svelte.ts";
import { Draft } from "#lib/draft.svelte.ts";
import { setLeaveGuard } from "#lib/leave-guard.ts";
import { m } from "#lib/paraglide/messages.js";
import { runningInTauri } from "#lib/tauri.ts";
import {
	getThemeChoice,
	setThemeChoice,
	type ThemeChoice,
} from "#lib/theme.svelte.ts";
import { isUnanswered } from "#lib/transport/unanswered.ts";
import { PUBLIC_OTEL_ENABLED } from "$app/env/public";
import { beforeNavigate, goto } from "$app/navigation";

const settings = $derived(getSettings());
const users = $derived(getUsers());

const roleLabel = $derived<Record<UserRole, string>>({
	[UserRole.UNSPECIFIED]: m.role_unknown(),
	[UserRole.READ_ONLY]: m.role_readonly(),
	[UserRole.OPERATOR]: m.role_operator(),
	[UserRole.ADMIN]: m.role_admin(),
});

const roleOptions = [UserRole.READ_ONLY, UserRole.OPERATOR, UserRole.ADMIN];

// New-user form.
let newUsername = $state("");
let newPassword = $state("");
let newRole = $state<UserRole>(UserRole.READ_ONLY);
/** Why the last change to the users failed; unclear without an answer. */
let userError = $state.raw<{ unclear: boolean; reason?: string }>();

$effect(() => {
	void loadSettings();
	void loadUsers();
});

// One draft per section, since the device saves them separately.
const time = new Draft(
	() => {
		const saved = getSettings()?.time;
		return (
			saved && {
				ntpEnabled: saved.ntpEnabled,
				ntpServers: saved.ntpServers.join(", "),
				timezone: saved.timezone,
			}
		);
	},
	reloadSettings,
	(form) =>
		setTimeSettings({
			...form,
			ntpServers: splitList(form.ntpServers),
			currentTime: settings?.time?.currentTime,
			synchronized: settings?.time?.synchronized ?? false,
		}),
);
const network = new Draft(
	() => {
		const saved = getSettings()?.network;
		return (
			saved && {
				mode: saved.mode,
				ipAddress: saved.ipAddress,
				gateway: saved.gateway,
				dnsServers: saved.dnsServers.join(", "),
				hostname: saved.hostname,
			}
		);
	},
	reloadSettings,
	(form) =>
		setNetworkSettings({
			...form,
			dnsServers: splitList(form.dnsServers),
			macAddress: settings?.network?.macAddress ?? "",
		}),
);
const services = new Draft(
	() => {
		const saved = getSettings()?.services;
		return (
			saved && {
				sshEnabled: saved.sshEnabled,
				sshPort: saved.sshPort,
				snmpEnabled: saved.snmpEnabled,
				httpEnabled: saved.httpEnabled,
			}
		);
	},
	reloadSettings,
	setServiceSettings,
);

const drafts = [time, network, services];
const dirty = $derived(drafts.some((draft) => draft.changed.length > 0));

// What the user was about to do, while asked about unsaved changes.
let held = $state.raw<() => void>();

beforeNavigate((navigation) => {
	const { from, to, type, cancel } = navigation;
	if (!dirty || (to && to.url.pathname === from?.url.pathname)) return;
	cancel();
	// Closing or reloading the tab: the browser asks.
	if (type === "leave") return;
	if (type === "popstate") {
		// Ask once the browser is back on this page, where the delta counts from.
		const { delta } = navigation;
		const ask = () => {
			held = () => history.go(delta);
		};
		addEventListener("popstate", ask, { once: true });
	} else if (to) held = () => void goto(to.url);
});

$effect(() =>
	setLeaveGuard((action) => {
		if (dirty) held = action;
		else action();
	}),
);

function leave(): void {
	for (const draft of drafts) draft.discard();
	held?.();
}

function submit(draft: { save(): Promise<void> }) {
	return (event: SubmitEvent) => {
		event.preventDefault();
		void draft.save();
	};
}

const timeLabels = $derived({
	ntpEnabled: m.settings_time_ntp(),
	timezone: m.settings_time_timezone(),
	ntpServers: m.settings_time_servers(),
});
const networkLabels = $derived({
	hostname: m.settings_network_hostname(),
	mode: m.settings_network_mode(),
	ipAddress: m.settings_network_ip(),
	gateway: m.settings_network_gateway(),
	dnsServers: m.settings_network_dns(),
});
const serviceLabels = $derived({
	sshEnabled: m.settings_services_ssh(),
	sshPort: m.settings_services_ssh_port(),
	snmpEnabled: m.settings_services_snmp(),
	httpEnabled: m.settings_services_http(),
});
const sections = $derived([
	{ id: "users", label: m.settings_section_users(), changed: false },
	{
		id: "time",
		label: m.settings_section_time(),
		changed: time.changed.length > 0,
	},
	{
		id: "network",
		label: m.settings_section_network(),
		changed: network.changed.length > 0,
	},
	{
		id: "services",
		label: m.settings_section_services(),
		changed: services.changed.length > 0,
	},
	{ id: "interface", label: m.settings_section_interface(), changed: false },
]);

const themeOptions: { value: ThemeChoice; label: () => string }[] = [
	{ value: "system", label: m.theme_system },
	{ value: "light", label: m.theme_light },
	{ value: "dark", label: m.theme_dark },
];

function splitList(value: string): string[] {
	return value
		.split(",")
		.map((v) => v.trim())
		.filter((v) => v.length > 0);
}

/** Run a change to the users; a failure is shown and the list read again. */
async function changeUsers(change: () => Promise<void>): Promise<boolean> {
	userError = undefined;
	try {
		await change();
		return true;
	} catch (err) {
		userError = isUnanswered(err)
			? { unclear: true }
			: { unclear: false, reason: ConnectError.from(err).rawMessage };
		await loadUsers();
		return false;
	}
}

async function submitRole(
	select: HTMLSelectElement,
	username: string,
): Promise<void> {
	const role = Number(select.value);
	if (await changeUsers(() => setUserRole(username, role))) return;
	// The saved role is still the same, so Svelte would leave the refused one shown.
	const saved = getUsers().find((user) => user.username === username);
	if (saved) select.value = String(saved.role);
}

async function submitNewUser(event: SubmitEvent): Promise<void> {
	event.preventDefault();
	if (!newUsername || !newPassword) return;
	const created = await changeUsers(() =>
		createUser(newUsername, newPassword, newRole),
	);
	if (!created) return;
	newUsername = "";
	newPassword = "";
	newRole = UserRole.READ_ONLY;
}
</script>

<svelte:head>
	<title>{brand.name} · {m.settings_title()}</title>
</svelte:head>

<PageHeader title={m.settings_title()} />

<div class="grid items-start gap-x-8 gap-y-6 lg:grid-cols-[13rem_minmax(0,1fr)]">
	<nav aria-label={m.settings_title()} class="hidden lg:sticky lg:top-6 lg:mt-9 lg:block">
		<ul class="border-t-2 border-border-strong text-sm">
			{#each sections as section (section.id)}
				<li>
					<a
						href="#{section.id}"
						class="nav-row min-h-row border-border px-3.5"
					>
						{section.label}
						{#if section.changed}
							<span class="ml-1 font-bold text-accent" aria-hidden="true">*</span>
						{/if}
					</a>
				</li>
			{/each}
		</ul>
	</nav>

	<div class="flex min-w-0 flex-col gap-8">
		<div id="users" class="scroll-mt-6">
			<!-- Users & permissions -->
			<Panel title={m.settings_section_users()}>
				<Table>
					<thead>
						<tr>
							<th>{m.settings_users_username()}</th>
							<th>{m.settings_users_role()}</th>
							<th class="text-right">{m.settings_users_col_actions()}</th>
						</tr>
					</thead>
					<tbody>
						{#each users as user (user.username)}
							<tr>
								<td class="font-medium">{user.username}</td>
								<td>
									<select
										value={user.role}
										onchange={(e) => submitRole(e.currentTarget, user.username)}
										class="field"
									>
										{#each roleOptions as role (role)}
											<option value={role}>{roleLabel[role]}</option>
										{/each}
									</select>
								</td>
								<td class="text-right">
									<Button
										variant="ghost"
										size="icon"
										aria-label={m.settings_users_delete()}
										onclick={() => changeUsers(() => deleteUser(user.username))}
									>
										<Trash2 class="size-4" aria-hidden="true" />
									</Button>
								</td>
							</tr>
						{/each}
					</tbody>
				</Table>

				{#if userError}
					<Notice
						tone={userError.unclear ? "warn" : "error"}
						headline={userError.unclear ? m.users_change_unconfirmed() : m.users_change_failed()}
						role="alert"
						class="mt-3"
					>
						{userError.reason}
					</Notice>
				{/if}

				<form class="flex flex-wrap items-end gap-3 px-3.5 py-3" onsubmit={submitNewUser}>
					<label class="flex grow flex-col gap-1 text-sm sm:grow-0">
						<span class="text-foreground-muted">{m.settings_users_username()}</span>
						<input
							bind:value={newUsername}
							required
							class="field"
						/>
					</label>
					<label class="flex grow flex-col gap-1 text-sm sm:grow-0">
						<span class="text-foreground-muted">{m.settings_users_password()}</span>
						<input
							type="password"
							bind:value={newPassword}
							required
							class="field"
						/>
					</label>
					<label class="flex grow flex-col gap-1 text-sm sm:grow-0">
						<span class="text-foreground-muted">{m.settings_users_role()}</span>
						<select bind:value={newRole} class="field">
							{#each roleOptions as role (role)}
								<option value={role}>{roleLabel[role]}</option>
							{/each}
						</select>
					</label>
					<Button type="submit">{m.settings_users_create()}</Button>
				</form>
			</Panel>
		</div>
		<div id="time" class="scroll-mt-6">
			<!-- Time -->
			<Panel title={m.settings_section_time()}>
				{#if time.value}
					<form onsubmit={submit(time)}>
						<SettingRow label={timeLabels.ntpEnabled} changed={time.changed.includes("ntpEnabled")} inline>
							<input type="checkbox" bind:checked={time.value.ntpEnabled} class="size-5 justify-self-start" />
						</SettingRow>
						<SettingRow label={timeLabels.timezone} changed={time.changed.includes("timezone")}>
							<input bind:value={time.value.timezone} class="field font-mono" />
						</SettingRow>
						<SettingRow label={timeLabels.ntpServers} changed={time.changed.includes("ntpServers")}>
							<input bind:value={time.value.ntpServers} class="field font-mono" />
						</SettingRow>
						<SettingRow label={m.settings_time_synced()} control={false}>
							<span>
								<Badge variant={settings?.time?.synchronized ? "ok" : "warn"}>
									{settings?.time?.synchronized ? m.label_yes() : m.label_no()}
								</Badge>
							</span>
						</SettingRow>
						<SettingRow label={m.settings_time_current()} control={false}>
							<span class="font-mono">
								{settings?.time?.currentTime
									? timestampDate(settings.time.currentTime).toISOString()
									: "—"}
							</span>
						</SettingRow>
						<SaveBar draft={time} labels={timeLabels} />
					</form>
				{/if}
			</Panel>
		</div>
		<div id="network" class="scroll-mt-6">
			<!-- Network -->
			<Panel title={m.settings_section_network()}>
				{#if network.value}
					<form onsubmit={submit(network)}>
						<SettingRow label={networkLabels.hostname} changed={network.changed.includes("hostname")}>
							<input bind:value={network.value.hostname} class="field font-mono" />
						</SettingRow>
						<SettingRow label={networkLabels.mode} changed={network.changed.includes("mode")}>
							<select bind:value={network.value.mode} class="field">
								<option value={AddressMode.DHCP}>{m.address_mode_dhcp()}</option>
								<option value={AddressMode.STATIC}>{m.address_mode_static()}</option>
							</select>
						</SettingRow>
						<SettingRow label={networkLabels.ipAddress} changed={network.changed.includes("ipAddress")}>
							<input bind:value={network.value.ipAddress} class="field font-mono" disabled={network.value.mode === AddressMode.DHCP} />
						</SettingRow>
						<SettingRow label={networkLabels.gateway} changed={network.changed.includes("gateway")}>
							<input bind:value={network.value.gateway} class="field font-mono" disabled={network.value.mode === AddressMode.DHCP} />
						</SettingRow>
						<SettingRow label={networkLabels.dnsServers} changed={network.changed.includes("dnsServers")}>
							<input bind:value={network.value.dnsServers} class="field font-mono" />
						</SettingRow>
						<SettingRow label={m.settings_network_mac()} control={false}>
							<span class="font-mono">{settings?.network?.macAddress ?? "—"}</span>
						</SettingRow>
						<SaveBar draft={network} labels={networkLabels} />
					</form>
				{/if}
			</Panel>
		</div>
		<div id="services" class="scroll-mt-6">
			<!-- Services -->
			<Panel title={m.settings_section_services()}>
				{#if services.value}
					<form onsubmit={submit(services)}>
						<SettingRow label={serviceLabels.sshEnabled} changed={services.changed.includes("sshEnabled")} inline>
							<input type="checkbox" bind:checked={services.value.sshEnabled} class="size-5 justify-self-start" />
						</SettingRow>
						<SettingRow label={serviceLabels.sshPort} changed={services.changed.includes("sshPort")}>
							<input
								type="number"
								bind:value={services.value.sshPort}
								min="1"
								max="65535"
								required
								class="field w-28 font-mono"
							/>
						</SettingRow>
						<SettingRow label={serviceLabels.snmpEnabled} changed={services.changed.includes("snmpEnabled")} inline>
							<input type="checkbox" bind:checked={services.value.snmpEnabled} class="size-5 justify-self-start" />
						</SettingRow>
						<SettingRow label={serviceLabels.httpEnabled} changed={services.changed.includes("httpEnabled")} inline>
							<input type="checkbox" bind:checked={services.value.httpEnabled} class="size-5 justify-self-start" />
						</SettingRow>
						<SaveBar draft={services} labels={serviceLabels} />
					</form>
				{/if}
			</Panel>
		</div>
		<div id="interface" class="scroll-mt-6">
			<!-- What this browser shows, not the device. -->
			<Panel title={m.settings_section_interface()}>
				<SettingRow label={m.settings_language()} control={false}>
					<LanguageSwitcher />
				</SettingRow>
				<SettingRow label={m.settings_theme()}>
					<select bind:value={getThemeChoice, setThemeChoice} class="field">
						{#each themeOptions as option (option.value)}
							<option value={option.value}>{option.label()}</option>
						{/each}
					</select>
				</SettingRow>
				<SettingRow label={m.settings_telemetry()} control={false}>
					<span>{PUBLIC_OTEL_ENABLED ? m.settings_telemetry_on() : m.settings_telemetry_off()}</span>
				</SettingRow>
				<SettingRow label={m.settings_runtime()} control={false}>
					<span>{runningInTauri() ? m.runtime_desktop() : m.runtime_browser()}</span>
				</SettingRow>
				<SettingRow label={m.settings_licenses()} control={false}>
					<!-- The desktop shell opens no second window. -->
					<a href="/licenses.txt" target={runningInTauri() ? undefined : "_blank"} class="justify-self-start text-accent underline underline-offset-2 hover:text-accent-hover">
						{m.settings_licenses_show()}
					</a>
				</SettingRow>
			</Panel>
		</div>
	</div>
</div>

<ConfirmDialog
	open={held !== undefined}
	headline={m.settings_unsaved()}
	confirmLabel={m.settings_leave_confirm()}
	cancelLabel={m.settings_leave_stay()}
	onconfirm={leave}
	onclose={() => {
		held = undefined;
	}}
>
	{m.settings_leave()}
</ConfirmDialog>
