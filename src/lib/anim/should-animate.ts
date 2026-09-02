/**
 * Gating for the optional login art animation.
 *
 * The animated scene is a progressive enhancement layered over the static CSS
 * placeholder in LoginArt. It boots only when it is both wanted and worthwhile,
 * so the decision is kept as a pure function of an explicit environment
 * snapshot — trivially unit-testable, no globals to stub — with a thin impure
 * reader (`readAnimationEnv`) as the only browser boundary.
 */

/** The Tailwind `lg` breakpoint; below it the art panel is `hidden`. */
const LG_BREAKPOINT = 1024;

export interface AnimationEnv {
	/** User asked software to minimise non-essential motion. */
	reducedMotion: boolean;
	/** Viewport width in CSS pixels. */
	viewportWidth: number;
}

/**
 * Decide whether to run the animated login scene. Honour reduced-motion as a
 * hard opt-out, and skip entirely on viewports where the panel is not shown.
 */
export function shouldAnimateArt(env: AnimationEnv): boolean {
	if (env.reducedMotion) return false;
	if (env.viewportWidth < LG_BREAKPOINT) return false;
	return true;
}

/**
 * Snapshot the current browser environment. Outside the browser (or with no
 * `matchMedia`) it reports the most conservative answer, so the animation
 * never boots on the server or in a headless build.
 */
export function readAnimationEnv(): AnimationEnv {
	if (
		typeof window === "undefined" ||
		typeof window.matchMedia !== "function"
	) {
		return { reducedMotion: true, viewportWidth: 0 };
	}
	return {
		reducedMotion: window.matchMedia("(prefers-reduced-motion: reduce)")
			.matches,
		viewportWidth: window.innerWidth,
	};
}
