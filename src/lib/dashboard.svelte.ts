/**
 * Dashboard favorites.
 *
 * Tracks which widgets a user has starred so the dashboard can surface them.
 * Persisted in localStorage (UI preference, not session data). Widget ids refer
 * to the metrics nodes advertise (`<nodeId>/<metricId>`, see `data/capabilities.ts`).
 */

const STORAGE_KEY = "facet-dashboard-favorites";

function readInitial(): string[] {
	if (typeof localStorage === "undefined") {
		return [];
	}
	const raw = localStorage.getItem(STORAGE_KEY);
	if (raw === null) {
		return [];
	}
	try {
		const parsed: unknown = JSON.parse(raw);
		return Array.isArray(parsed)
			? parsed.filter((x): x is string => typeof x === "string")
			: [];
	} catch {
		return [];
	}
}

let favorites = $state<string[]>(readInitial());

function persist(): void {
	if (typeof localStorage !== "undefined") {
		localStorage.setItem(STORAGE_KEY, JSON.stringify(favorites));
	}
}

export function getFavorites(): readonly string[] {
	return favorites;
}

export function isFavorite(id: string): boolean {
	return favorites.includes(id);
}

export function toggleFavorite(id: string): void {
	favorites = favorites.includes(id)
		? favorites.filter((f) => f !== id)
		: [...favorites, id];
	persist();
}
