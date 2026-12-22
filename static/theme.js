// SPDX-License-Identifier: Apache-2.0 OR MIT
// Copyright (c) The Kyanite Authors

// Sets the colour scheme before first paint: the stored choice, else the
// system's. A blocking file rather than an inline script, so that a CSP needs
// no hash for it. src/lib/theme.svelte.ts takes over from here.
let theme;
try {
	theme = localStorage.getItem("facet-theme");
} catch {
	// Storage is blocked: follow the system.
}
if (theme !== "light" && theme !== "dark") {
	theme = matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}
document.documentElement.dataset.theme = theme;
