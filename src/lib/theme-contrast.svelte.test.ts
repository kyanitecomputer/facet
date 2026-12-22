// SPDX-License-Identifier: Apache-2.0 OR MIT
// Copyright (c) The Kyanite Authors

import { afterEach, beforeEach, describe, expect, it } from "vitest";
import "../app.css";

const brands = import.meta.glob<string>(
	["./brand/*/accent.css", "../../e2e/example-brand/accent.css"],
	{ query: "?inline", import: "default", eager: true },
);

const canvas = new OffscreenCanvas(1, 1).getContext("2d", {
	willReadFrequently: true,
});

/** sRGB bytes of a colour token; the canvas converts OKLCH as the page does. */
function rgb(token: string): number[] {
	if (!canvas) throw new Error("no 2d context");
	const probe = document.createElement("i");
	probe.style.color = `var(--${token})`;
	document.body.append(probe);
	canvas.fillStyle = getComputedStyle(probe).color;
	probe.remove();
	canvas.fillRect(0, 0, 1, 1);
	return [...canvas.getImageData(0, 0, 1, 1).data.slice(0, 3)];
}

function luminance(token: string): number {
	const [r, g, b] = rgb(token).map((byte) => {
		const v = byte / 255;
		return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
	});
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
	const [x, y] = [luminance(a), luminance(b)];
	return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

const surfaces = ["surface", "surface-muted", "band", "hover", "selected"];
const text = [
	"foreground",
	"foreground-muted",
	"foreground-subtle",
	"accent",
	"ok",
	"warn",
	"error",
];

/** [foreground, background, minimum]: WCAG 1.4.3 text, 1.4.11 controls. */
const pairs: [string, string, number][] = [
	...surfaces.flatMap((bg) =>
		text.map((fg): [string, string, number] => [fg, bg, 4.5]),
	),
	...surfaces.map((bg): [string, string, number] => ["control", bg, 3]),
	["accent-foreground", "accent", 4.5],
	["accent-foreground", "accent-hover", 4.5],
	...["ok", "warn", "error"].flatMap((tone): [string, string, number][] => [
		[tone, `${tone}-tint`, 4.5],
		["foreground-muted", `${tone}-tint`, 4.5],
	]),
];

const root = document.documentElement;

describe.each(Object.entries(brands))("colour tokens (%s)", (_file, css) => {
	const style = document.createElement("style");
	beforeEach(() => {
		style.textContent = css;
		document.head.append(style);
	});
	afterEach(() => {
		style.remove();
		root.removeAttribute("data-theme");
	});

	it.each(["light", "dark"])("keep readable contrast (%s)", (theme) => {
		root.dataset.theme = theme;
		for (const [fg, bg, minimum] of pairs) {
			expect
				.soft(contrast(fg, bg), `${fg} on ${bg}`)
				.toBeGreaterThanOrEqual(minimum);
		}
	});
});
