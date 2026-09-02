<script lang="ts">
/**
 * LoginArt — decorative "space" panel shown beside the login form.
 *
 * The base layer is a static, dependency-free CSS scene (gradient sky +
 * starfield + horizon glow) that always renders. Over it, an optional animated
 * three.js scene mounts into `host` as a progressive enhancement — but only
 * when `shouldAnimateArt` agrees (motion allowed, panel actually visible). The
 * three.js code lives in a separate module reached through a dynamic import, so
 * `three` stays out of the main login bundle and off the server/headless path.
 *
 * Purely decorative, hence aria-hidden — it carries no information a
 * screen-reader user needs.
 */
import type { Attachment } from "svelte/attachments";
import { readAnimationEnv, shouldAnimateArt } from "$lib/anim/should-animate";

interface Props {
	class?: string;
}

const { class: className = "" }: Props = $props();

/**
 * Mount the optional three.js scene into the element, or leave the CSS
 * placeholder alone when animation is not wanted. Runs only in the browser
 * once the element is in the DOM; the returned teardown disposes the scene.
 */
const scene: Attachment<HTMLElement> = (el) => {
	if (!shouldAnimateArt(readAnimationEnv())) return;

	let alive = true;
	let dispose = (): void => {};

	import("$lib/anim/login-scene").then(({ createLoginScene }) => {
		if (!alive) {
			return;
		}
		dispose = createLoginScene(el).dispose;
	});

	return () => {
		alive = false;
		dispose();
	};
};
</script>

<div
	class="login-art relative overflow-hidden {className}"
	aria-hidden="true"
>
	<div class="login-art-stars absolute inset-0"></div>
	<div class="login-art-glow absolute inset-x-0 bottom-0 h-1/3"></div>

	<!-- Optional three.js scene mounts its <svg> here, above the CSS backdrop. -->
	<div {@attach scene} class="pointer-events-none absolute inset-0"></div>

	<div class="absolute inset-x-0 bottom-0 p-10 text-right">
		<p class="text-sm font-medium text-white/70">Kyanite control plane</p>
	</div>
</div>

<style>
	.login-art {
		background:
			radial-gradient(
				120% 90% at 80% 0%,
				oklch(0.45 0.16 var(--brand-hue)) 0%,
				oklch(0.28 0.13 var(--brand-hue)) 45%,
				oklch(0.17 0.08 var(--brand-neutral-hue)) 100%
			);
	}

	/* A cheap starfield: three layered radial-gradient dot grids at different
	 * scales, offset so they do not visibly tile. */
	.login-art-stars {
		background-image:
			radial-gradient(1.5px 1.5px at 20% 30%, white 50%, transparent 50%),
			radial-gradient(1px 1px at 70% 20%, white 50%, transparent 50%),
			radial-gradient(1.5px 1.5px at 40% 70%, white 50%, transparent 50%),
			radial-gradient(1px 1px at 85% 60%, white 50%, transparent 50%),
			radial-gradient(1px 1px at 55% 45%, white 50%, transparent 50%),
			radial-gradient(1.5px 1.5px at 10% 80%, white 50%, transparent 50%),
			radial-gradient(1px 1px at 90% 85%, white 50%, transparent 50%);
		opacity: 0.55;
	}

	.login-art-glow {
		background: linear-gradient(
			to top,
			oklch(0.72 0.16 var(--brand-hue) / 0.45),
			transparent
		);
	}
</style>
