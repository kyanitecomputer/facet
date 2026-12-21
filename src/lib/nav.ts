/**
 * Navigation model for the app shell.
 *
 * Items are grouped into sections. `labelKey` maps to a Paraglide message id so
 * labels stay translated across all locales. `icon` is a Lucide Svelte
 * component, imported per-icon so unused icons are tree-shaken out of the bundle.
 */

import type { NodeSummary } from "@kyanite/schema/schema/v1/node_pb";
import type { LucideIcon } from "@lucide/svelte";
import Activity from "@lucide/svelte/icons/activity";
import LayoutDashboard from "@lucide/svelte/icons/layout-dashboard";
import Monitor from "@lucide/svelte/icons/monitor";
import ScrollText from "@lucide/svelte/icons/scroll-text";
import Server from "@lucide/svelte/icons/server";
import Settings from "@lucide/svelte/icons/settings";
import type { m } from "#lib/paraglide/messages.js";
import { supportsMonitoring, supportsRemote } from "./data/capabilities";
import type { Topology } from "./transport/select";

export type MessageKey = keyof typeof m;

/** A surface an item needs some node (or the topology) to support. */
export type NavRequirement = "remote" | "monitoring" | "eventLog";

export interface NavItem {
	href: string;
	labelKey: MessageKey;
	icon: LucideIcon;
	/** Hidden unless satisfied; items without one are always shown. */
	requires?: NavRequirement;
}

export interface NavSection {
	labelKey: MessageKey;
	items: NavItem[];
}

export const navSections: NavSection[] = [
	{
		labelKey: "nav_section_operate",
		items: [
			{ href: "/", labelKey: "nav_dashboard", icon: LayoutDashboard },
			{ href: "/nodes", labelKey: "nav_nodes", icon: Server },
			{
				href: "/remote",
				labelKey: "nav_remote",
				icon: Monitor,
				requires: "remote",
			},
		],
	},
	{
		labelKey: "nav_section_observe",
		items: [
			{
				href: "/monitoring",
				labelKey: "nav_monitoring",
				icon: Activity,
				requires: "monitoring",
			},
			{
				href: "/logs",
				labelKey: "nav_logs",
				icon: ScrollText,
				requires: "eventLog",
			},
		],
	},
	{
		labelKey: "nav_section_system",
		items: [{ href: "/settings", labelKey: "nav_settings", icon: Settings }],
	},
];

/** Flattened list of every navigable item, in sidebar order. */
export const navItems: NavItem[] = navSections.flatMap(
	(section) => section.items,
);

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
 * The sections to show for the nodes discovered so far: items nothing supports
 * are dropped, and so are the sections left empty. Until the inventory arrives
 * only the unconditional items show.
 */
export function visibleNavSections(
	nodes: readonly NodeSummary[],
	topology: Topology,
): NavSection[] {
	return navSections
		.map((section) => ({
			...section,
			items: section.items.filter((item) =>
				isSupported(item.requires, nodes, topology),
			),
		}))
		.filter((section) => section.items.length > 0);
}
