<script lang="ts" module>
export type TimeSeriesData = ReadonlyArray<ReadonlyArray<number | null>>;

export interface TimeSeriesSeries {
	label: string;
	/** Stroke colour; defaults to the built-in palette when omitted. */
	stroke?: string;
}
</script>

<script lang="ts">
import { untrack } from "svelte";
import uPlot from "uplot";
import { getTheme } from "#lib/theme.svelte.ts";
import { cn } from "#lib/utils.ts";
import "uplot/dist/uPlot.min.css";

interface Props {
	data: TimeSeriesData;
	series: TimeSeriesSeries[];
	height?: number;
	class?: string;
}

let { data, series, height = 240, class: className }: Props = $props();

const PALETTE_SIZE = 5;

let el = $state<HTMLDivElement>();
let chart: uPlot | undefined;

function buildOptions(width: number, target: Element): uPlot.Options {
	// Canvas cannot use CSS variables, so resolve the tokens here.
	const styles = getComputedStyle(target);
	const token = (name: string) => styles.getPropertyValue(name).trim();
	const axis: uPlot.Axis = {
		stroke: token("--foreground-subtle"),
		grid: { stroke: token("--border"), width: 1 },
		ticks: { stroke: token("--border"), width: 1 },
	};
	return {
		width,
		height,
		series: [
			{},
			...series.map((s, i) => ({
				label: s.label,
				stroke: s.stroke ?? token(`--chart-${(i % PALETTE_SIZE) + 1}`),
				width: 2,
			})),
		],
		axes: [axis, axis],
		legend: { show: series.length > 1 },
		cursor: { drag: { x: true, y: false } },
	};
}

// uPlot is an imperative canvas library: create the instance once, keep it sized
// to the container via a ResizeObserver, and push new samples with setData.
$effect(() => {
	const target = el;
	if (!target) return;
	// Rebuild on a theme switch: the canvas holds resolved colours.
	getTheme();
	const width = target.clientWidth || 600;
	const instance = new uPlot(
		untrack(() => buildOptions(width, target)),
		untrack(() => data) as uPlot.AlignedData,
		target,
	);
	chart = instance;

	const observer = new ResizeObserver(() => {
		instance.setSize({ width: target.clientWidth || width, height: untrack(() => height) });
	});
	observer.observe(target);

	return () => {
		observer.disconnect();
		instance.destroy();
		chart = undefined;
	};
});

$effect(() => {
	const next = data;
	chart?.setData(next as uPlot.AlignedData);
});
</script>

<div bind:this={el} class={cn("w-full", className)}></div>
