<script lang="ts">
/**
 * LoginArt: decorative panel shown beside the login form.
 *
 * A flat circuit board in the brand colour: 45-degree traces and ring pads, our
 * own drawing. A brand with a login image has it in the middle instead of a chip.
 * Purely decorative, hence aria-hidden.
 *
 * (An animated three.js wireframe version lives dormant in $lib/anim/login-scene.)
 */
import { brand } from "#brand";

interface Props {
	class?: string;
}

const { class: className = "" }: Props = $props();

// Buses of parallel traces. They end behind the chip or login image.
const traces = [
	"M0 150H190L330 290V420",
	"M0 176H179L304 301V420",
	"M0 202H168L278 312V420",
	"M900 96H742L610 228V420",
	"M900 122H753L636 239V420",
	"M900 148H764L662 250V420",
	"M900 174H775L688 261V420",
	"M250 900V742L372 620V480",
	"M276 900V753L398 631V480",
	"M302 900V764L424 642V480",
	"M900 742H770L640 612V480",
	"M900 768H759L614 623V480",
];

// Short stubs that end in a pad on the open board.
const stubs = [
	{ d: "M452 0V96L486 130V178", x: 486, y: 186 },
	{ d: "M426 0V107L460 141V204", x: 460, y: 212 },
	{ d: "M0 640H96L132 676H172", x: 180, y: 676 },
	{ d: "M0 614H107L143 650H198", x: 206, y: 650 },
	{ d: "M560 900V806L526 772V730", x: 526, y: 722 },
];
</script>

<div
	class="login-art relative overflow-hidden {className}"
	aria-hidden="true"
>
	<svg
		class="absolute inset-0 size-full"
		viewBox="0 0 900 900"
		preserveAspectRatio="xMidYMid slice"
		fill="none"
		stroke="currentColor"
		stroke-width="3"
		stroke-linejoin="round"
	>
		{#each traces as d (d)}
			<path {d} />
		{/each}
		{#if !brand.loginImage}
			<!-- A chip for the buses to end at. -->
			<rect class="chip" x="230" y="330" width="480" height="240" />
			<circle cx="262" cy="362" r="9" />
		{/if}
		{#each stubs as stub (stub.d)}
			<path d={stub.d} />
			<circle cx={stub.x} cy={stub.y} r="7" />
		{/each}
	</svg>

	{#if brand.loginImage}
		<img
			src={brand.loginImage}
			alt=""
			class="absolute left-1/2 top-1/2 w-[80%] max-w-[760px] -translate-x-1/2 -translate-y-1/2"
		/>
	{/if}

	<p class="absolute bottom-10 right-10 font-mono text-sm text-white/80">
		{brand.vendor} {brand.name}
	</p>
</div>

<style>
	/* The same board in both schemes. */
	.login-art {
		--board: color-mix(in oklab, var(--brand-light) 85%, black);
		background-color: var(--board);
		color: color-mix(in oklab, var(--brand-light) 85%, white);
	}

	.chip {
		fill: var(--board);
	}
</style>
