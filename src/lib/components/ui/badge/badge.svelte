<script lang="ts" module>
import type { HTMLAttributes } from "svelte/elements";
import type { WithElementRef } from "#lib/utils.ts";

export type BadgeVariant =
	| "default"
	| "ok"
	| "warn"
	| "error"
	| "muted"
	| "outline";

export type BadgeProps = WithElementRef<
	HTMLAttributes<HTMLSpanElement>,
	HTMLSpanElement
> & {
	variant?: BadgeVariant;
};
</script>

<script lang="ts">
import { cn } from "#lib/utils.ts";

let {
	variant = "default",
	class: className,
	ref = $bindable(null),
	children,
	...rest
}: BadgeProps = $props();

const base = "inline-flex items-center gap-1.5 border px-1.5 py-px text-xs font-semibold";

const variants: Record<BadgeVariant, string> = {
	default: "border-accent text-accent",
	ok: "border-ok bg-ok-tint text-ok",
	warn: "border-warn bg-warn-tint text-warn",
	error: "border-error bg-error-tint text-error",
	muted: "border-border-strong bg-surface text-foreground-muted",
	outline: "border-border-strong bg-surface text-foreground",
};

const classes = $derived(cn(base, variants[variant], className));
</script>

<span bind:this={ref} class={classes} {...rest}>{@render children?.()}</span>
