import { describe, expect, it } from "vitest";
import { shouldAnimateArt } from "./should-animate";

describe("shouldAnimateArt", () => {
	it("animates on a wide viewport with motion allowed", () => {
		expect(
			shouldAnimateArt({ reducedMotion: false, viewportWidth: 1440 }),
		).toBe(true);
	});

	it("never animates when reduced motion is requested", () => {
		expect(shouldAnimateArt({ reducedMotion: true, viewportWidth: 1440 })).toBe(
			false,
		);
	});

	it("skips viewports below the lg breakpoint (panel is hidden there)", () => {
		expect(
			shouldAnimateArt({ reducedMotion: false, viewportWidth: 1023 }),
		).toBe(false);
		// Exactly at the breakpoint the panel shows, so animate.
		expect(
			shouldAnimateArt({ reducedMotion: false, viewportWidth: 1024 }),
		).toBe(true);
	});

	it("reduced motion wins even on a wide viewport", () => {
		expect(shouldAnimateArt({ reducedMotion: true, viewportWidth: 3840 })).toBe(
			false,
		);
	});
});
