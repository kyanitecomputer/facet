<script lang="ts" module>
import type {
	HTMLAnchorAttributes,
	HTMLButtonAttributes,
} from "svelte/elements";
import type { WithElementRef } from "#lib/utils.ts";

export type ButtonVariant = "default" | "outline" | "ghost" | "destructive";
export type ButtonSize = "sm" | "md" | "icon";

export type ButtonProps = WithElementRef<
	HTMLButtonAttributes & HTMLAnchorAttributes,
	HTMLButtonElement | HTMLAnchorElement
> & {
	variant?: ButtonVariant;
	size?: ButtonSize;
};
</script>

<script lang="ts">
import { cn } from "#lib/utils.ts";

let {
	variant = "default",
	size = "md",
	class: className,
	href,
	disabled = false,
	onclick,
	ref = $bindable(null),
	children,
	...rest
}: ButtonProps = $props();

const base =
	"inline-flex items-center justify-center gap-2 whitespace-nowrap border text-sm transition-colors aria-disabled:cursor-not-allowed aria-disabled:border-dashed aria-disabled:border-border-strong aria-disabled:bg-transparent aria-disabled:text-foreground-subtle";

const variants: Record<ButtonVariant, string> = {
	default:
		"border-accent bg-accent font-semibold text-accent-foreground not-aria-disabled:hover:border-accent-hover not-aria-disabled:hover:bg-accent-hover",
	outline:
		"border-border-strong bg-surface font-medium hover:border-foreground-muted hover:bg-hover",
	ghost: "border-transparent font-medium hover:border-border-strong hover:bg-hover",
	// Outlined, never filled: the filled button is always the safe default.
	destructive:
		"border-error font-semibold text-error inset-ring inset-ring-error hover:bg-error-tint",
};

const sizes: Record<ButtonSize, string> = {
	sm: "min-h-8 px-3 pointer-coarse:min-h-control",
	md: "min-h-control px-4",
	icon: "size-control",
};

// Not the native attribute: a button that disables itself, as Save does, would
// drop the keyboard focus to the page.
const handleClick: typeof onclick = (event: MouseEvent) => {
	if (disabled) event.preventDefault();
	else (onclick as ((event: MouseEvent) => void) | undefined)?.(event);
};

const classes = $derived(cn(base, variants[variant], sizes[size], className));
</script>

{#if href}
	<a bind:this={ref} {href} class={classes} {onclick} {...rest}>
		{@render children?.()}
	</a>
{:else}
	<button bind:this={ref} class={classes} aria-disabled={disabled || undefined} onclick={handleClick} {...rest}>
		{@render children?.()}
	</button>
{/if}
