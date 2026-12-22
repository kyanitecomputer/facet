/**
 * Theme (colour scheme) preference.
 *
 * Follows the system until the user picks one; the pick is kept in
 * localStorage. `<html data-theme="…">` carries the result, which `app.css`
 * keys its light/dark tokens off. `static/theme.js` sets it before first paint
 * (no flash); this store keeps it reactive afterwards.
 */

export type Theme = "dark" | "light";

const STORAGE_KEY = "facet-theme";

const systemDark = matchMedia("(prefers-color-scheme: dark)");

function storedTheme(): Theme | null {
	try {
		const stored = localStorage.getItem(STORAGE_KEY);
		return stored === "light" || stored === "dark" ? stored : null;
	} catch {
		return null;
	}
}

function currentTheme(): Theme {
	return storedTheme() ?? (systemDark.matches ? "dark" : "light");
}

let theme = $state<Theme>(currentTheme());

function apply(next: Theme): void {
	theme = next;
	document.documentElement.dataset.theme = next;
}

systemDark.addEventListener("change", () => apply(currentTheme()));
// Another tab picked a scheme.
addEventListener("storage", () => apply(currentTheme()));

export function getTheme(): Theme {
	return theme;
}

/** Switch to the other scheme and remember it over the system's. */
export function toggleTheme(): void {
	const next = theme === "dark" ? "light" : "dark";
	try {
		localStorage.setItem(STORAGE_KEY, next);
	} catch {
		// Storage is blocked: the choice lasts until the page is reloaded.
	}
	apply(next);
}
