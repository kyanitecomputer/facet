/**
 * Theme (colour scheme) preference.
 *
 * Follows the system unless the user picked a scheme; the pick is kept in
 * localStorage. `<html data-theme="…">` carries the result, which `app.css`
 * keys its light/dark tokens off. `static/theme.js` sets it before first paint
 * (no flash); this store keeps it reactive afterwards.
 */

export type Theme = "dark" | "light";
export type ThemeChoice = Theme | "system";

const STORAGE_KEY = "facet-theme";

const systemDark = matchMedia("(prefers-color-scheme: dark)");

function storedChoice(): ThemeChoice {
	try {
		const stored = localStorage.getItem(STORAGE_KEY);
		return stored === "light" || stored === "dark" ? stored : "system";
	} catch {
		return "system";
	}
}

function resolve(choice: ThemeChoice): Theme {
	if (choice !== "system") return choice;
	return systemDark.matches ? "dark" : "light";
}

let choice = $state<ThemeChoice>(storedChoice());
let theme = $state<Theme>(resolve(storedChoice()));

function apply(next: ThemeChoice): void {
	choice = next;
	theme = resolve(next);
	document.documentElement.dataset.theme = theme;
}

systemDark.addEventListener("change", () => apply(choice));
// Another tab picked a scheme.
addEventListener("storage", () => apply(storedChoice()));

export function getTheme(): Theme {
	return theme;
}

export function getThemeChoice(): ThemeChoice {
	return choice;
}

/** Pick a scheme and remember it; "system" forgets the pick. */
export function setThemeChoice(next: ThemeChoice): void {
	try {
		if (next === "system") localStorage.removeItem(STORAGE_KEY);
		else localStorage.setItem(STORAGE_KEY, next);
	} catch {
		// Storage is blocked: the choice lasts until the page is reloaded.
	}
	apply(next);
}

/** Switch to the other scheme and remember it over the system's. */
export function toggleTheme(): void {
	setThemeChoice(theme === "dark" ? "light" : "dark");
}
