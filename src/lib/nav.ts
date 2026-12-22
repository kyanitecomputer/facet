/**
 * Navigation model for the app shell.
 *
 * `label` is a Paraglide message, called on render so it follows the locale.
 * `icon` is a Lucide Svelte component, imported per-icon so unused icons
 * are tree-shaken out of the bundle.
 */

import type { NodeSummary } from "@kyanite/schema/schema/v1/node_pb";
import type { LucideIcon } from "@lucide/svelte";
import Activity from "@lucide/svelte/icons/activity";
import LayoutDashboard from "@lucide/svelte/icons/layout-dashboard";
import Monitor from "@lucide/svelte/icons/monitor";
import ScrollText from "@lucide/svelte/icons/scroll-text";
import Server from "@lucide/svelte/icons/server";
import Settings from "@lucide/svelte/icons/settings";
import { m } from "#lib/paraglide/messages.js";
import { supportsMonitoring, supportsRemote } from "./data/capabilities";
import type { Topology } from "./transport/select";

/** A surface an item needs some node (or the topology) to support. */
export type NavRequirement = "remote" | "monitoring" | "eventLog";

export interface NavItem {
	href: string;
	label: () => string;
	icon: LucideIcon;
	/** Hidden unless satisfied; items without one are always shown. */
	requires?: NavRequirement;
}

/** Page of a node. Ids are free text, so they need escaping. */
export function nodeHref(id: string): string {
	return `/nodes/${encodeURIComponent(id)}`;
}

/** Every navigable item, in display order. */
export const navItems: NavItem[] = [
	{ href: "/", label: m.nav_dashboard, icon: LayoutDashboard },
	{ href: "/nodes", label: m.nav_nodes, icon: Server },
	{
		href: "/remote",
		label: m.nav_remote,
		icon: Monitor,
		requires: "remote",
	},
	{
		href: "/monitoring",
		label: m.nav_monitoring,
		icon: Activity,
		requires: "monitoring",
	},
	{
		href: "/logs",
		label: m.nav_logs,
		icon: ScrollText,
		requires: "eventLog",
	},
	{ href: "/settings", label: m.nav_settings, icon: Settings },
];

/**
 * The event log page shows sample entries until a node can serve a real one
 * (no capability for it exists yet), so only the fabric demo offers it.
 */
function supportsEventLog(topology: Topology): boolean {
	return topology === "fabric";
}

function isSupported(
	requirement: NavRequirement | undefined,
	nodes: readonly NodeSummary[],
	topology: Topology,
): boolean {
	switch (requirement) {
		case undefined:
			return true;
		case "remote":
			return supportsRemote(nodes);
		case "monitoring":
			return supportsMonitoring(nodes);
		case "eventLog":
			return supportsEventLog(topology);
	}
}

/**
 * The items to show for the nodes discovered so far: those nothing supports are
 * dropped. Until the inventory arrives only the unconditional ones show. An
 * embedded device is its only node, so the node list gives way to that node.
 */
export function visibleNavItems(
	nodes: readonly NodeSummary[],
	topology: Topology,
): NavItem[] {
	return navItems
		.filter((item) => isSupported(item.requires, nodes, topology))
		.map((item) =>
			item.href === "/nodes" && topology === "embedded"
				? {
						...item,
						href: nodes.length > 0 ? nodeHref(nodes[0].id) : item.href,
						label: m.nav_system,
					}
				: item,
		);
}
